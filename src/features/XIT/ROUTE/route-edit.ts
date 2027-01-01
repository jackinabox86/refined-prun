import { linkedRtId } from '@src/features/XIT/ROUTE/route-delete';
import type { GameRoute } from '@src/features/XIT/RTACT/game-route';
import type {
  LoadLimit,
  RouteSpec,
  RouteStep,
  RouteStop,
  StoreTarget,
  UnloadLimit,
} from '@src/features/XIT/RTACT/route-spec';

// The route as XIT ROUTEEDIT holds it. Keys are for the page only: a step or stop that is new
// has no game id yet.
export type DraftStep = RouteStep & { key: string };

export interface DraftStop extends Omit<RouteStop, 'steps'> {
  key: string;
  steps: DraftStep[];
}

export interface RouteDraft {
  stops: DraftStop[];
  loop: boolean;
}

export type StepKind = RouteStep['kind'];

// Edits not in the game yet, by route id. RTEXEC takes over the ROUTEEDIT tile, so a run that is
// cancelled halfway leaves the rest here for the next time the page opens.
export const unappliedDrafts = new Map<string, RouteDraft>();

// A route goes by the name the player gave it: in the game, else on the ROUTECONFIG route linked
// to it. The id shows when there is no name, or beside a name that two routes share.
export function routeChoices(
  gameRoutes: readonly { naturalId: string; name: string | null }[],
  configRoutes: readonly { name: string; rtId?: string }[],
): { id: string; label: string }[] {
  const named = gameRoutes.map(({ naturalId: id, name }) => {
    const config = configRoutes.find(x => linkedRtId(x)?.toUpperCase() === id);
    const given = [name, config?.name].map(x => x?.trim() ?? '').find(x => x.length > 0);
    return { id, name: given ?? id };
  });
  return named.map(({ id, name }) => {
    const shared = named.some(x => x.id !== id && x.name === name);
    return { id, label: shared ? `${name} (${id})` : name };
  });
}

let nextKey = 0;

function newKey() {
  nextKey++;
  return `new-${nextKey}`;
}

export function draftFrom(route: GameRoute): RouteDraft {
  return {
    loop: route.loop,
    stops: route.stops.map(stop => ({
      id: stop.id,
      key: stop.id,
      query: stop.query,
      fuelUsage: stop.fuelUsage,
      reactorUsage: stop.reactorUsage,
      gateway: stop.gateway,
      ftlPreference: stop.ftlPreference,
      steps: stop.steps.map(step => ({ ...structuredClone(step), key: step.id })),
    })),
  };
}

// The keys go along. Nothing past this page reads them, and the package parser drops them.
export function draftSpec(draft: RouteDraft): RouteSpec {
  return { loop: draft.loop, stops: draft.stops };
}

export function copyStep(step: DraftStep): DraftStep {
  return { ...structuredClone(toRaw(step)), id: undefined, key: newKey() };
}

export function copyStop(stop: DraftStop): DraftStop {
  return { ...toRaw(stop), id: undefined, key: newKey(), steps: stop.steps.map(copyStep) };
}

// A new stop keeps the game's own flight settings until the player types others.
export function newStop(query: string): DraftStop {
  return {
    key: newKey(),
    query,
    steps: [],
    fuelUsage: 0.25,
    reactorUsage: 0.5,
    gateway: true,
    ftlPreference: 'LEAST_JUMPS',
  };
}

export function newStep(kind: StepKind): DraftStep {
  const key = newKey();
  const zero = { mode: 'units' as const, amount: 0 };
  const capacity = { mode: 'capacity' as const };
  const all = { mode: 'all' as const };
  switch (kind) {
    case 'load':
      return { key, kind, ticker: '', min: zero, max: capacity, retain: 0, target: 'both' };
    case 'unload':
      return { key, kind, ticker: '', min: zero, max: all, target: 'both' };
    case 'unload-all':
      return { key, kind, target: 'both' };
    case 'refuel':
      return { key, kind, tank: 'STL', source: 'local', min: capacity, max: capacity };
    case 'unload-fuel':
      return { key, kind, tank: 'STL', min: all, max: all };
    case 'wait':
      return { key, kind, amount: 1, unit: 'hours' };
    default:
      return { key, kind };
  }
}

// "120", or the start of "capacity" (loads and refuels) or "all" (unloads).
export function parseLimitText(text: string, kind: StepKind): LoadLimit | UnloadLimit | undefined {
  const word = text.trim().toLowerCase();
  const unloads = kind === 'unload' || kind === 'unload-fuel';
  if (word.length > 0 && !unloads && 'capacity'.startsWith(word)) {
    return { mode: 'capacity' };
  }
  if (word.length > 0 && unloads && 'all carried'.startsWith(word)) {
    return { mode: 'all' };
  }
  const amount = Number(word.replace(/,/g, ''));
  return word.length > 0 && Number.isInteger(amount) && amount >= 0
    ? { mode: 'units', amount }
    : undefined;
}

export function limitText(limit: LoadLimit | UnloadLimit): string {
  return limit.mode === 'units' ? String(limit.amount) : limit.mode;
}

// What the game's editor would not save. Undefined when the step is fine.
export function stepProblem(
  step: RouteStep,
  isMaterial: (ticker: string) => boolean,
): string | undefined {
  if (step.kind === 'wait') {
    return Number.isInteger(step.amount) && step.amount > 0
      ? undefined
      : 'Wait needs a whole number above 0.';
  }
  if (!('min' in step)) {
    return undefined;
  }
  if ('ticker' in step && !isMaterial(step.ticker)) {
    return step.ticker.length === 0 ? 'Enter a material ticker.' : `No material ${step.ticker}.`;
  }
  const { min, max } = step;
  if (min.mode !== 'units' && max.mode === 'units') {
    return 'Maximum is below minimum.';
  }
  if (min.mode === 'units' && max.mode === 'units' && min.amount > max.amount) {
    return 'Maximum is below minimum.';
  }
  return undefined;
}

// The store choice shared by a stop's steps. Undefined when they differ or none has one.
export function stopTarget(stop: { steps: readonly RouteStep[] }): StoreTarget | undefined {
  const targets = new Set(
    stop.steps.flatMap(step => ('target' in step ? [step.target ?? 'both'] : [])),
  );
  return targets.size === 1 ? [...targets][0] : undefined;
}

export function setStopTarget(stop: { steps: RouteStep[] }, target: StoreTarget) {
  for (const step of stop.steps) {
    if (step.kind === 'load' || step.kind === 'unload' || step.kind === 'unload-all') {
      step.target = target;
    }
  }
}
