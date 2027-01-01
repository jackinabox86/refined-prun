import type {
  LoadLimit,
  RouteStep,
  RouteStop,
  StoreTarget,
  UnloadLimit,
  WaitUnit,
} from '@src/features/XIT/RTACT/route-spec';
import {
  getEntityNameFromAddress,
  getEntityNaturalIdFromAddress,
} from '@src/infrastructure/prun-api/data/addresses';

// A game route in RouteSpec terms. Every stop and step carries the game's id.
export interface GameStop extends RouteStop {
  id: string;
  steps: (RouteStep & { id: string })[];
  // The location's natural id and name, either of which a RouteStop query can hold.
  places: string[];
}

export interface GameRoute {
  stops: GameStop[];
  loop: boolean;
}

// Undefined when the route holds a step type this version does not know. Editing around an
// unread step could delete it, so the caller has to stop.
export function readGameRoute(route: PrunApi.ShipRoute): GameRoute | undefined {
  const stops: GameStop[] = [];
  for (const waypoint of route.waypoints) {
    const steps: (RouteStep & { id: string })[] = [];
    for (const raw of waypoint.steps) {
      const step = readStep(raw);
      if (step === undefined) {
        return undefined;
      }
      steps.push({ ...step, id: raw.id });
    }
    const places = [
      getEntityNaturalIdFromAddress(waypoint.destination),
      getEntityNameFromAddress(waypoint.destination),
    ].filter((place): place is string => place !== undefined && place.length > 0);
    stops.push({
      id: waypoint.id,
      query: places[0] ?? '',
      places,
      steps,
      fuelUsage: waypoint.fuelUsageFactor,
      reactorUsage: waypoint.reactorUsageFactor,
      gateway: waypoint.preferences?.useGateways,
      ftlPreference: waypoint.preferences?.ftlPreference,
    });
  }
  return { stops, loop: route.repeats };
}

const targets: Record<string, StoreTarget> = {
  BASE: 'base',
  WAREHOUSE: 'warehouse',
  BASE_AND_WAREHOUSE: 'both',
};

const waitUnits: Record<string, WaitUnit> = {
  SECONDS: 'seconds',
  MINUTES: 'minutes',
  HOURS: 'hours',
  DAYS: 'days',
};

function readStep(raw: PrunApi.ShipRouteStep): RouteStep | undefined {
  const target = raw.stores === undefined ? 'both' : targets[raw.stores];
  const tank = raw.fuel === 'STL' || raw.fuel === 'FTL' ? raw.fuel : undefined;
  const ticker = raw.material?.ticker;
  switch (raw.type) {
    case 'LOAD': {
      const min = loadLimit(raw.minimum);
      const max = loadLimit(raw.maximum);
      if (ticker === undefined || min === undefined || max === undefined || target === undefined) {
        return undefined;
      }
      return { kind: 'load', ticker, min, max, retain: raw.retain ?? 0, target };
    }
    case 'UNLOAD': {
      const min = unloadLimit(raw.minimum);
      const max = unloadLimit(raw.maximum);
      if (ticker === undefined || min === undefined || max === undefined || target === undefined) {
        return undefined;
      }
      return { kind: 'unload', ticker, min, max, target };
    }
    case 'UNLOAD_ALL':
      return target === undefined ? undefined : { kind: 'unload-all', target };
    case 'REFUEL': {
      const min = loadLimit(raw.minimum);
      const max = loadLimit(raw.maximum);
      const source = raw.source === 'LOCAL_STORE' ? 'local' : 'ship';
      if (tank === undefined || min === undefined || max === undefined) {
        return undefined;
      }
      return { kind: 'refuel', tank, source, min, max };
    }
    case 'UNLOAD_FUEL': {
      const min = unloadLimit(raw.minimum);
      const max = unloadLimit(raw.maximum);
      if (tank === undefined || min === undefined || max === undefined) {
        return undefined;
      }
      return { kind: 'unload-fuel', tank, min, max };
    }
    case 'WAIT': {
      const unit = waitUnits[raw.unit ?? ''];
      if (unit === undefined || raw.amount === undefined) {
        return undefined;
      }
      return { kind: 'wait', amount: raw.amount, unit };
    }
    case 'LOAD_SHIPMENT':
      return { kind: 'load-shipment' };
    case 'UNLOAD_SHIPMENT':
      return { kind: 'unload-shipment' };
    default:
      return undefined;
  }
}

function loadLimit(raw: PrunApi.ShipRouteLimit | undefined): LoadLimit | undefined {
  if (raw?.type === 'CAPACITY') {
    return { mode: 'capacity' };
  }
  return raw?.type === 'ABSOLUTE' ? { mode: 'units', amount: raw.units } : undefined;
}

// The game sends CAPACITY for an unload's All carried.
function unloadLimit(raw: PrunApi.ShipRouteLimit | undefined): UnloadLimit | undefined {
  const limit = loadLimit(raw);
  return limit?.mode === 'capacity' ? { mode: 'all' } : (limit as UnloadLimit | undefined);
}
