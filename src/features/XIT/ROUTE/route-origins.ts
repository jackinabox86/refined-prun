import { addMaterials } from '@src/features/XIT/ACT/material-groups/resupply/milk-run';
import {
  departureBill,
  MIN_WORKFORCE_DAYS,
  planOriginSegments,
} from '@src/features/XIT/ROUTE/route-load';
import {
  fuelCargoLoads,
  legPayloads,
  paddedLegSeconds,
  planSegmentTanks,
  routeSupplyDays,
  waitSeconds,
} from '@src/features/XIT/ROUTE/route-calc';
import { originVisitIndexes } from '@src/features/XIT/ROUTE/route-stops';
import { billTotals } from '@src/features/XIT/DISPATCH/utils';
import { configLegSeconds, matchConfigRoute, routeEta } from '@src/features/XIT/ROUTE/route-eta';
import {
  countdownDays,
  daysToMs,
  drawTotal,
  drawsCovered,
  firstShortDraw,
  laterOriginLoads,
  lapMs,
  lapStarts,
  loadingAtOrigin,
  nextLapStart,
  unassignedCxLoads,
  withFuelBuffer,
  type OriginDraw,
} from '@src/features/XIT/ROUTE/route-supply';
import {
  cargoForRouteShip,
  fuelCapacities,
  shipForRoute,
} from '@src/features/XIT/ROUTE/owned-ship';
import {
  getEntityNameFromAddress,
  getEntityNaturalIdFromAddress,
} from '@src/infrastructure/prun-api/data/addresses';
import { exchangesStore } from '@src/infrastructure/prun-api/data/exchanges';
import { flightsStore } from '@src/infrastructure/prun-api/data/flights';
import { shipRoutesStore } from '@src/infrastructure/prun-api/data/ship-routes';
import { shipsStore } from '@src/infrastructure/prun-api/data/ships';
import { sitesStore } from '@src/infrastructure/prun-api/data/sites';
import { storagesStore } from '@src/infrastructure/prun-api/data/storage';
import { warehousesStore } from '@src/infrastructure/prun-api/data/warehouses';
import { userData } from '@src/store/user-data';

// The countdown looks this far ahead at least. Past it, the origin reads as covered.
const MIN_HORIZON_DAYS = 30;

// Why a departure loads what it does:
// - planned: no ship runs the route, so a first full load departs now.
// - loading: the ship is loading now, so it takes the full load.
// - unknownLap: the lap time is unknown, so the load cannot be cut to a top-up.
// - topUp: only what the bases use since the departure before.
// - stretch: a later origin visit of the lap under way.
export type RestockReason = 'planned' | 'loading' | 'unknownLap' | 'topUp' | 'stretch';

export interface RestockDraw extends OriginDraw {
  reason: RestockReason;
  // Supply days the load was planned for. Undefined is the route's own supply days.
  supplyDays?: number;
  // The origin visit a stretch loads at, as an ordinal.
  visit?: number;
}

export interface RestockRun {
  route: UserData.ShippingRoute;
  // Undefined when no ship runs the route.
  ship: string | undefined;
  draws: RestockDraw[];
}

export interface OriginRow {
  key: string;
  kind: 'cx' | 'base';
  id: string;
  label: string;
  // Looping routes that start here, and how many of them have a ship running them.
  // A one-way route still draws on the store below, but it is not counted here.
  routes: number;
  running: number;
  // Days to the first lap the store cannot load. Undefined when covered up to horizonDays.
  countdown: number | undefined;
  horizonDays: number;
  // A running route's lap could not be priced or timed, so the countdown may be late.
  partial: boolean;
  // What the routes need bought here for the resupply days, before stock: every
  // departure estimated inside them, at its full load.
  restock: Record<string, number>;
  // The departures `restock` adds up, one entry per ship and per route no ship runs.
  // Rounded up entry by entry. XIT RESTOCKLOG explains the bill from these.
  restockRuns: RestockRun[];
  // Every running lap's load here, up to horizonDays.
  draws: OriginDraw[];
  // How many of those loads the store covers before the first it cannot.
  covered: number;
}

// A saved stop's location id: an exchange's station (ANT), a base's planet (ZV-759c).
export function stopLocationId(stop: UserData.ShippingRouteStop) {
  return stop.kind === 'cx' ? (exchangesStore.getNaturalIdFromCode(stop.id) ?? stop.id) : stop.id;
}

function originLabel(stop: UserData.ShippingRouteStop) {
  if (stop.kind === 'cx') {
    return exchangesStore.getNaturalIdFromCode(stop.id) ?? stop.id;
  }
  const site = sitesStore.getByPlanetNaturalId(stop.id);
  return site === undefined ? stop.id : (getEntityNameFromAddress(site.address) ?? stop.id);
}

// What one lap takes out of the origin store: the departure load ROUTECONFIG
// plans for the RT, plus, on a loop, refilling the tanks that lap burned. Same
// inputs as ROUTECONFIG. Undefined when ROUTECONFIG could not plan the load either.
// `supplyDays` replaces the route's supply days: a top-up lap only replaces what
// the bases used since the last departure, because each base visit sends the
// unused rest home to the origin.
export function originLapNeed(route: UserData.ShippingRoute, supplyDays?: number) {
  const lap = planLap(route, supplyDays);
  if (lap === undefined) {
    return undefined;
  }
  const { segments } = lap;
  const first = segments[0];
  if (first === undefined) {
    return undefined;
  }
  let need = departureBill(first.bases, first.plan.sourced, first.plan.departureExtra);
  for (let i = 1; i < segments.length; i++) {
    const segment = segments[i];
    if (segment === undefined) {
      continue;
    }
    need = addMaterials(
      need,
      departureBill(segment.bases, segment.plan.sourced, segment.plan.departureExtra),
    );
  }
  const refill = lapTankRefill(route, lap);
  if (refill.stl > 0) {
    need.SF = (need.SF ?? 0) + refill.stl;
  }
  if (refill.ftl > 0) {
    need.FF = (need.FF ?? 0) + refill.ftl;
  }
  return need;
}

type LapPlan = NonNullable<ReturnType<typeof planLap>>;

// The fuel that refills the tanks a whole lap burned, one refill per origin visit.
// A one-way route does not come back to refill.
export function lapTankRefill(route: UserData.ShippingRoute, lap: LapPlan) {
  if (route.loop === false) {
    return { stl: 0, ftl: 0 };
  }
  const { caps, tanks } = lap;
  let stl = caps.stl - (tanks.stl.at(-1)?.level ?? caps.stl);
  let ftl = caps.ftl - (tanks.ftl.at(-1)?.level ?? caps.ftl);
  if (tanks.arrivals.length > 1) {
    stl = 0;
    ftl = 0;
    for (const arrival of tanks.arrivals) {
      stl += caps.stl - arrival.stl;
      ftl += caps.ftl - arrival.ftl;
    }
  }
  return { stl: Math.max(0, Math.ceil(stl)), ftl: Math.max(0, Math.ceil(ftl)) };
}

// The fuel that refills the tanks a ship arrives with at a later origin visit.
export function visitTankRefill(lap: LapPlan, visit: number) {
  const arrival = lap.tanks.arrivals[visit - 1];
  if (arrival === undefined) {
    return { stl: 0, ftl: 0 };
  }
  return {
    stl: Math.max(0, Math.ceil(lap.caps.stl - arrival.stl)),
    ftl: Math.max(0, Math.ceil(lap.caps.ftl - arrival.ftl)),
  };
}

// The tons ROUTECONFIG plans aboard on each TRANSITS leg. Undefined until the
// route has a load: no supply days yet and some base still on the supply-days bill.
export function routeLegPayloads(route: UserData.ShippingRoute) {
  const planned = route.stops.some(stop => stop.kind === 'base' && stop.supply === undefined);
  if (planned && !(lapSupplyDays(route) > 0)) {
    return undefined;
  }
  const lap = planLap(route);
  const hold = cargoForRouteShip(route);
  if (lap === undefined || hold === undefined) {
    return undefined;
  }
  const segments = lap.segments.map(segment => ({
    originIndex: segment.originIndex,
    departure: departureBill(segment.bases, segment.plan.sourced, segment.plan.departureExtra),
    bills: new Map(segment.bases.map(base => [base.naturalId, base.bill])),
    loaded: segment.plan.loadedByStop,
  }));
  // The test flight's payload cannot exceed the hold. ROUTECONFIG flags an overload.
  return legPayloads(route.stops, segments, route.loop, x => billTotals(x).weight).map(tons =>
    Math.min(tons, hold.weightCapacity),
  );
}

// `supplyDays` plans a top-up over that many days, without the full-day workforce
// minimum. Without it, the lap carries the route's full load.
export function planLap(route: UserData.ShippingRoute, supplyDays?: number) {
  const hold = cargoForRouteShip(route);
  if (hold === undefined) {
    return undefined;
  }
  const days = supplyDays ?? lapSupplyDays(route);
  const caps = fuelCapacities(shipForRoute(route));
  const origins = originVisitIndexes(route.stops);
  const tanks = planSegmentTanks(caps.stl, caps.ftl, route.legs ?? [], origins);
  const fuel = fuelCargoLoads(tanks.stl, tanks.ftl, origins.length > 0 ? origins : [0]);
  const minWorkforceDays = supplyDays === undefined ? MIN_WORKFORCE_DAYS : 0;
  const segments = planOriginSegments(route.stops, days, fuel, hold, route.loop, minWorkforceDays);
  if (segments === undefined || segments.length === 0) {
    return undefined;
  }
  return { caps, tanks, fuel, segments, minWorkforceDays };
}

// What a later origin visit (ordinal >= 1) takes out of the origin stockpile:
// the load for the stretch after it, plus refilling the tanks it arrives with,
// with the fuel buffer. originLapNeed counts the same at the lap's first departure.
function originStretchNeed(route: UserData.ShippingRoute, visit: number, supplyDays?: number) {
  const lap = planLap(route, supplyDays);
  const segment = lap?.segments[visit];
  if (lap === undefined || segment === undefined) {
    return undefined;
  }
  const need = departureBill(segment.bases, segment.plan.sourced, segment.plan.departureExtra);
  const refill = visitTankRefill(lap, visit);
  if (refill.stl > 0) {
    need.SF = (need.SF ?? 0) + refill.stl;
  }
  if (refill.ftl > 0) {
    need.FF = (need.FF ?? 0) + refill.ftl;
  }
  return withFuelBuffer(need);
}

// What one lap draws from the origin stockpile: originLapNeed with the fuel
// buffer. The countdown, the CX reserve and restock all plan with this, so the
// buffer is bought and held, while the RT itself still loads the exact amount.
function stockpileLapNeed(route: UserData.ShippingRoute, supplyDays?: number) {
  const need = originLapNeed(route, supplyDays);
  return need === undefined ? undefined : withFuelBuffer(need);
}

// The supply days one working set carries.
function lapSupplyDays(route: UserData.ShippingRoute) {
  const padded =
    sumBy(paddedLegSeconds(route.legs ?? []), seconds => seconds) + waitSeconds(route.wait);
  return routeSupplyDays(route.days, padded);
}

export function originStoreStock(stop: UserData.ShippingRouteStop) {
  let store: PrunApi.Store | undefined;
  if (stop.kind === 'cx') {
    const warehouse = warehousesStore.getByEntityNaturalId(
      exchangesStore.getNaturalIdFromCode(stop.id),
    );
    store = storagesStore.getById(warehouse?.storeId);
  } else {
    const site = sitesStore.getByPlanetNaturalId(stop.id);
    store = (site === undefined ? undefined : storagesStore.getByAddressableId(site.siteId))?.find(
      x => x.type === 'STORE',
    );
  }
  const stock: Record<string, number> = {};
  for (const item of store?.items ?? []) {
    const quantity = item.quantity;
    if (quantity) {
      stock[quantity.material.ticker] = (stock[quantity.material.ticker] ?? 0) + quantity.amount;
    }
  }
  return stock;
}

interface Running {
  route: UserData.ShippingRoute;
  ship: string;
  laps: number[];
  // Later origin visits of the lap under way that have not loaded yet.
  laterLoads: { visit: number; time: number }[];
  // The first lap is now and its working set still comes out of the origin.
  loadingNow: boolean;
  repeats: boolean;
  lapMs: number | undefined;
  partial: boolean;
}

function runningRoutes(now: number, until: number) {
  const running: Running[] = [];
  for (const execution of shipRoutesStore.all.value) {
    const ship = shipsStore.getById(execution.shipId);
    const waypoints = execution.route.waypoints;
    const waypointIds = waypoints.map(x => getEntityNaturalIdFromAddress(x.destination));
    const saved = matchConfigRoute(
      waypointIds,
      ship?.registration,
      userData.routes,
      stopLocationId,
    );
    if (saved === undefined) {
      continue;
    }
    const currentId = waypointIds[execution.waypointIndex];
    const atWaypoint =
      ship !== undefined &&
      !ship.flightId &&
      currentId !== undefined &&
      getEntityNaturalIdFromAddress(ship.address ?? undefined) === currentId;
    const legSeconds = configLegSeconds(saved, execution.route.repeats);
    const eta = routeEta({
      execution,
      now,
      flightArrival: flightsStore.getById(execution.flightId)?.arrival.timestamp,
      atWaypoint,
      legSeconds,
    });
    const lap = lapMs(waypoints, legSeconds);
    const next = nextLapStart(execution, eta, legSeconds);
    const loadingNow = loadingAtOrigin(execution, atWaypoint);
    // A ship loading at the first stop draws the whole lap there already.
    const later = loadingNow
      ? { loads: [], partial: false }
      : laterOriginLoads(execution, atWaypoint, originVisitIndexes(saved.stops), eta, now);
    running.push({
      route: saved,
      ship: ship?.name ?? ship?.registration ?? execution.shipId.slice(0, 8),
      laps: lapStarts({
        now,
        until,
        loadingNow,
        repeats: execution.route.repeats,
        nextLap: next.time,
        lapMs: lap,
      }),
      laterLoads: later.loads.filter(x => x.time < until),
      loadingNow: loadingNow && execution.route.repeats,
      repeats: execution.route.repeats,
      lapMs: lap,
      partial: next.partial || later.partial || (execution.route.repeats && lap === undefined),
    });
  }
  return running;
}

// A later lap's draw: the bases' use over the gap since the previous departure,
// plus that lap's fuel. Falls back to the full load when it cannot be planned.
function topUpNeeds(route: UserData.ShippingRoute, need: Record<string, number>) {
  const cache = new Map<number, Record<string, number>>();
  return (gapMs: number) => {
    let topUp = cache.get(gapMs);
    if (topUp === undefined) {
      topUp = stockpileLapNeed(route, gapMs / daysToMs(1)) ?? need;
      cache.set(gapMs, topUp);
    }
    return topUp;
  };
}

function roundUp(materials: Record<string, number>) {
  const result: Record<string, number> = {};
  for (const [ticker, amount] of Object.entries(materials)) {
    if (amount > 0) {
      result[ticker] = Math.ceil(amount);
    }
  }
  return result;
}

function addRestockRun(row: OriginRow, run: RestockRun, until: number) {
  const draws = run.draws.filter(x => x.time <= until);
  if (draws.length > 0) {
    row.restockRuns.push({ ...run, draws });
  }
}

export function originRows(now: number): OriginRow[] {
  const settings = userData.settings.routeSupply;
  const horizonDays = Math.max(MIN_HORIZON_DAYS, settings.days * 2, settings.yellow);
  const until = now + daysToMs(horizonDays);
  const running = runningRoutes(now, until);
  // Restock buys every departure estimated inside the restock days, so a fresh
  // restock's countdown reads at least that long.
  const restockUntil = now + daysToMs(settings.days);

  const rows = new Map<string, OriginRow & { stop: UserData.ShippingRouteStop }>();
  for (const route of userData.routes) {
    const stop = route.stops[0];
    if (stop === undefined) {
      continue;
    }
    const key = `${stop.kind}:${stop.id}`;
    let row = rows.get(key);
    if (row === undefined) {
      row = {
        key,
        kind: stop.kind,
        id: stop.id,
        label: originLabel(stop),
        routes: 0,
        running: 0,
        countdown: undefined,
        horizonDays,
        partial: false,
        restock: {},
        restockRuns: [],
        draws: [],
        covered: 0,
        stop,
      };
      rows.set(key, row);
    }
    const looping = route.loop !== false;
    if (looping) {
      row.routes++;
    }
    const mine = running.filter(x => x.route === route);
    if (mine.length === 0) {
      const need = stop.kind === 'cx' ? stockpileLapNeed(route) : undefined;
      const plan = unassignedCxLoads({
        now,
        until,
        looping: route.loop !== false,
        cx: stop.kind === 'cx',
        need,
        topUp: need === undefined ? undefined : topUpNeeds(route, need),
        legSeconds: configLegSeconds(route, true),
        waitMs: waitSeconds(route.wait) * 1000,
      });
      row.partial ||= plan.partial;
      const planned = plan.draws.map((draw, i): RestockDraw => {
        const base = { ...draw, route: route.id, planned: true };
        const previous = plan.draws[i - 1];
        return previous === undefined
          ? { ...base, reason: 'planned' }
          : { ...base, reason: 'topUp', supplyDays: (draw.time - previous.time) / daysToMs(1) };
      });
      row.draws.push(...planned);
      // Its first draw departs now and carries the full working set.
      if (need !== undefined) {
        row.restock = addMaterials(row.restock, drawTotal(plan.draws, restockUntil));
        addRestockRun(row, { route, ship: undefined, draws: planned }, restockUntil);
      }
      continue;
    }
    if (looping) {
      row.running += mine.length;
    }
    const need = stockpileLapNeed(route);
    if (need === undefined) {
      row.partial = true;
      continue;
    }
    const topUp = topUpNeeds(route, need);
    for (const run of mine) {
      row.partial ||= run.partial;
      const runDraws: RestockDraw[] = [];
      // The lap under way still loads its later stretches here. A looping ship
      // replaces one lap of those bases' use; a one-way ship takes the full bill.
      const stretchDays =
        run.repeats && run.lapMs !== undefined ? run.lapMs / daysToMs(1) : undefined;
      for (const load of run.laterLoads) {
        const stretch = originStretchNeed(route, load.visit, stretchDays);
        if (stretch === undefined) {
          row.partial = true;
          continue;
        }
        runDraws.push({
          time: load.time,
          need: stretch,
          route: route.id,
          reason: 'stretch',
          supplyDays: stretchDays,
          visit: load.visit,
        });
      }
      for (let i = 0; i < run.laps.length; i++) {
        const time = run.laps[i]!;
        // A ship loading now still takes its working set. One already out has
        // it on the route, so its first draw only replaces the lap before.
        const gap = i === 0 ? run.lapMs : time - run.laps[i - 1]!;
        if ((i === 0 && run.loadingNow) || gap === undefined) {
          const reason = i === 0 && run.loadingNow ? 'loading' : 'unknownLap';
          runDraws.push({ time, need, route: route.id, reason });
          continue;
        }
        runDraws.push({
          time,
          need: topUp(gap),
          route: route.id,
          reason: 'topUp',
          supplyDays: gap / daysToMs(1),
        });
      }
      row.draws.push(...runDraws);
      // A one-way route is never restocked for: it has no next lap.
      if (run.repeats) {
        row.restock = addMaterials(row.restock, drawTotal(runDraws, restockUntil));
        addRestockRun(row, { route, ship: run.ship, draws: runDraws }, restockUntil);
      }
    }
  }

  return [...rows.values()].map(({ stop, ...row }) => {
    const stock = originStoreStock(stop);
    return {
      ...row,
      countdown: countdownDays(now, firstShortDraw(row.draws, stock)),
      covered: drawsCovered(row.draws, stock),
      restock: roundUp(row.restock),
    };
  });
}
