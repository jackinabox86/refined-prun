import type { GameRoute, GameStop } from '@src/features/XIT/RTACT/game-route';
import {
  stepSummary,
  type LoadLimit,
  type RouteSpec,
  type RouteStep,
  type RouteStop,
  type UnloadLimit,
} from '@src/features/XIT/RTACT/route-spec';
import { sumBy } from '@src/utils/sum-by';

// One server action each, except that a new step or stop can need a save after it.
export type RouteOp =
  | { kind: 'add-stop'; stop: number }
  | { kind: 'delete-stop'; stopId: string }
  | { kind: 'order-stops'; movedId: string; ids: string[] }
  | { kind: 'edit-flight'; stop: number; stopId: string }
  | { kind: 'add-step'; stop: number; stopId: string; step: number }
  | { kind: 'edit-step'; stop: number; stopId: string; step: number; stepId: string }
  | { kind: 'delete-step'; stop: number; stopId: string; stepId: string }
  | { kind: 'order-steps'; stop: number; stopId: string; movedId: string; ids: string[] }
  | { kind: 'loop'; on: boolean };

// The game's values on a waypoint and a step right after the click that adds them.
const newStop = {
  fuelUsage: 0.25,
  reactorUsage: 0.5,
  gateway: true,
  ftlPreference: 'LEAST_JUMPS',
};

function limitsEqual(a: LoadLimit | UnloadLimit, b: LoadLimit | UnloadLimit) {
  return a.mode === b.mode && (a.mode !== 'units' || b.mode !== 'units' || a.amount === b.amount);
}

export function stepsEqual(a: RouteStep, b: RouteStep): boolean {
  switch (a.kind) {
    case 'load':
      return (
        b.kind === 'load' &&
        a.ticker === b.ticker &&
        limitsEqual(a.min, b.min) &&
        limitsEqual(a.max, b.max) &&
        (a.retain ?? 0) === (b.retain ?? 0) &&
        (a.target ?? 'both') === (b.target ?? 'both')
      );
    case 'unload':
      return (
        b.kind === 'unload' &&
        a.ticker === b.ticker &&
        limitsEqual(a.min, b.min) &&
        limitsEqual(a.max, b.max) &&
        (a.target ?? 'both') === (b.target ?? 'both')
      );
    case 'unload-all':
      return b.kind === 'unload-all' && (a.target ?? 'both') === (b.target ?? 'both');
    case 'refuel':
      return (
        b.kind === 'refuel' &&
        a.tank === b.tank &&
        a.source === b.source &&
        limitsEqual(a.min, b.min) &&
        limitsEqual(a.max, b.max)
      );
    case 'unload-fuel':
      return (
        b.kind === 'unload-fuel' &&
        a.tank === b.tank &&
        limitsEqual(a.min, b.min) &&
        limitsEqual(a.max, b.max)
      );
    case 'wait':
      return b.kind === 'wait' && a.unit === b.unit && a.amount === b.amount;
    default:
      return a.kind === b.kind;
  }
}

// Steps about the same thing: same kind, and the same material or tank.
function sameSubject(a: RouteStep, b: RouteStep) {
  if (a.kind !== b.kind) {
    return false;
  }
  if ('ticker' in a && 'ticker' in b) {
    return a.ticker === b.ticker;
  }
  return !('tank' in a && 'tank' in b) || a.tank === b.tank;
}

// For each wanted step, the index of the game step that becomes it. A step that is going away
// is reused for a new one of its kind: one save instead of a delete, an add, and a save.
export function matchSteps(
  current: readonly RouteStep[],
  wanted: readonly RouteStep[],
): (number | undefined)[] {
  const result: (number | undefined)[] = wanted.map(() => undefined);
  const used = new Set<number>();
  const passes: ((have: RouteStep, want: RouteStep) => boolean)[] = [
    (have, want) => want.id !== undefined && have.id === want.id,
    (have, want) => want.id === undefined && stepsEqual(have, want),
    (have, want) => want.id === undefined && sameSubject(have, want),
    (have, want) => want.id === undefined && have.kind === want.kind,
  ];
  for (const matches of passes) {
    for (let i = 0; i < wanted.length; i++) {
      if (result[i] !== undefined) {
        continue;
      }
      const at = current.findIndex((have, j) => !used.has(j) && matches(have, wanted[i]));
      if (at >= 0) {
        used.add(at);
        result[i] = at;
      }
    }
  }
  return result;
}

function stepsCost(current: readonly RouteStep[], wanted: readonly RouteStep[]) {
  const matched = matchSteps(current, wanted);
  let cost = 0;
  let kept = 0;
  for (let i = 0; i < wanted.length; i++) {
    const at = matched[i];
    if (at === undefined) {
      cost += addedStepClicks(wanted[i]);
      continue;
    }
    kept++;
    if (!stepsEqual(current[at], wanted[i])) {
      cost++;
    }
  }
  return cost + current.length - kept;
}

function samePlace(have: GameStop, query: string) {
  const wanted = query.trim().toLowerCase();
  return have.places.some(place => place.toLowerCase() === wanted);
}

// For each wanted stop, the index of the game waypoint that becomes it. A place visited more
// than once pairs the visits that differ least, so dropping one visit deletes that one.
function matchStops(current: readonly GameStop[], wanted: readonly RouteStop[]) {
  const result: (number | undefined)[] = wanted.map(stop => {
    const at = stop.id === undefined ? -1 : current.findIndex(have => have.id === stop.id);
    return at >= 0 ? at : undefined;
  });
  const used = new Set(result);
  const pairs: { want: number; have: number; cost: number }[] = [];
  for (let want = 0; want < wanted.length; want++) {
    if (result[want] !== undefined || wanted[want].id !== undefined) {
      continue;
    }
    for (let have = 0; have < current.length; have++) {
      if (!used.has(have) && samePlace(current[have], wanted[want].query)) {
        pairs.push({ want, have, cost: stepsCost(current[have].steps, wanted[want].steps) });
      }
    }
  }
  // The sort is stable, so a tie keeps the order the pairs were added in.
  pairs.sort((a, b) =>
    a.cost === b.cost ? Math.abs(a.want - a.have) - Math.abs(b.want - b.have) : a.cost - b.cost,
  );
  for (const pair of pairs) {
    if (result[pair.want] === undefined && !used.has(pair.have)) {
      result[pair.want] = pair.have;
      used.add(pair.have);
    }
  }
  return result;
}

// The wanted route with a game id on every stop and step that already has one in the game.
// What is left without an id is added; a game stop or step no wanted one claims is deleted.
// Ids are settled once, before the first edit, so a half-edited route never pairs differently.
export function linkRoute(current: GameRoute, wanted: RouteSpec): RouteSpec {
  const stops = matchStops(current.stops, wanted.stops);
  return {
    ...wanted,
    stops: wanted.stops.map((stop, i) => {
      const have = stops[i] === undefined ? undefined : current.stops[stops[i]];
      const steps = matchSteps(have?.steps ?? [], stop.steps);
      return {
        ...stop,
        id: have?.id,
        steps: stop.steps.map((step, j) => ({
          ...step,
          id: steps[j] === undefined ? undefined : have?.steps[steps[j]].id,
        })),
      };
    }),
  };
}

function percent(fraction: number) {
  return Math.min(100, Math.max(1, Math.round(fraction * 100)));
}

// The settings on Edit waypoint that differ. A setting the wanted stop leaves out is not touched.
export function flightChanges(
  have: Pick<RouteStop, 'fuelUsage' | 'reactorUsage' | 'gateway' | 'ftlPreference'>,
  want: RouteStop,
): Pick<RouteStop, 'fuelUsage' | 'reactorUsage' | 'gateway' | 'ftlPreference'> {
  const changes: ReturnType<typeof flightChanges> = {};
  for (const key of ['fuelUsage', 'reactorUsage'] as const) {
    const value = want[key];
    if (value !== undefined && percent(value) !== percent(have[key] ?? 0)) {
      changes[key] = value;
    }
  }
  if (want.gateway !== undefined && want.gateway !== have.gateway) {
    changes.gateway = want.gateway;
  }
  if (want.ftlPreference !== undefined && want.ftlPreference !== have.ftlPreference) {
    changes.ftlPreference = want.ftlPreference;
  }
  return changes;
}

function flightDiffers(have: Parameters<typeof flightChanges>[0], want: RouteStop) {
  return Object.keys(flightChanges(have, want)).length > 0;
}

// Undefined when the ids are already in the wanted order. Otherwise the first id out of place.
function firstMoved(current: readonly string[], wanted: readonly string[]) {
  return wanted.find((id, i) => id !== current[i]);
}

// What is left to do, in run order: the stop list first, then each stop's steps, then Loop.
// `wanted` comes from linkRoute. An order op waits until nothing is left to add or delete.
export function routeOps(current: GameRoute, wanted: RouteSpec): RouteOp[] {
  const ops: RouteOp[] = [];
  const have = new Map(current.stops.map(stop => [stop.id, stop]));
  for (let i = 0; i < wanted.stops.length; i++) {
    const id = wanted.stops[i].id;
    if (id === undefined || !have.has(id)) {
      ops.push({ kind: 'add-stop', stop: i });
    }
  }
  const stopIds = new Set(wanted.stops.map(stop => stop.id));
  for (const stop of current.stops) {
    if (!stopIds.has(stop.id)) {
      ops.push({ kind: 'delete-stop', stopId: stop.id });
    }
  }
  const keptStops = current.stops.map(stop => stop.id).filter(id => stopIds.has(id));
  const addsStops = ops.some(op => op.kind === 'add-stop');
  const stopOrder = wanted.stops.flatMap(stop =>
    stop.id !== undefined && have.has(stop.id) ? [stop.id] : [],
  );
  // New stops go on the end, so the order is also off when one belongs earlier.
  const landed = [...keptStops, ...wanted.stops.flatMap(x => (isNew(x, have) ? ['new'] : []))];
  const planned = wanted.stops.map(x => (isNew(x, have) ? 'new' : (x.id ?? '')));
  const movedStop = firstMoved(landed, planned);
  if (movedStop !== undefined) {
    ops.push({
      kind: 'order-stops',
      movedId: addsStops ? '' : movedStop,
      ids: addsStops ? [] : stopOrder,
    });
  }
  for (let i = 0; i < wanted.stops.length; i++) {
    const want = wanted.stops[i];
    const stop = want.id === undefined ? undefined : have.get(want.id);
    if (stop !== undefined) {
      ops.push(...stopOps(stop, want, i));
    }
  }
  if (wanted.loop !== undefined && wanted.loop !== current.loop) {
    ops.push({ kind: 'loop', on: wanted.loop });
  }
  return ops;
}

function isNew(item: { id?: string }, have: ReadonlyMap<string, unknown>) {
  return item.id === undefined || !have.has(item.id);
}

function stopOps(current: GameStop, want: RouteStop, stop: number): RouteOp[] {
  const ops: RouteOp[] = [];
  const stopId = current.id;
  if (flightDiffers(current, want)) {
    ops.push({ kind: 'edit-flight', stop, stopId });
  }
  const have = new Map(current.steps.map(step => [step.id, step]));
  for (let i = 0; i < want.steps.length; i++) {
    const step = want.steps[i];
    const existing = step.id === undefined ? undefined : have.get(step.id);
    if (existing === undefined) {
      ops.push({ kind: 'add-step', stop, stopId, step: i });
    } else if (!stepsEqual(existing, step)) {
      ops.push({ kind: 'edit-step', stop, stopId, step: i, stepId: existing.id });
    }
  }
  const wantedIds = new Set(want.steps.map(step => step.id));
  for (const step of current.steps) {
    if (!wantedIds.has(step.id)) {
      ops.push({ kind: 'delete-step', stop, stopId, stepId: step.id });
    }
  }
  const kept = current.steps.map(step => step.id).filter(id => wantedIds.has(id));
  const added = want.steps.filter(step => isNew(step, have));
  const moved = firstMoved(
    [...kept, ...added.map(() => 'new')],
    want.steps.map(step => (isNew(step, have) ? 'new' : (step.id ?? ''))),
  );
  if (moved !== undefined) {
    const ready = added.length === 0;
    ops.push({
      kind: 'order-steps',
      stop,
      stopId,
      movedId: ready ? moved : '',
      ids: ready ? want.steps.map(step => step.id ?? '') : [],
    });
  }
  return ops;
}

const unit = { mode: 'units' as const, amount: 1 };
const hundred = { mode: 'units' as const, amount: 100 };
const capacity = { mode: 'capacity' as const };

function newStepLike(step: RouteStep): RouteStep {
  switch (step.kind) {
    case 'load':
    case 'unload':
      return { kind: step.kind, ticker: 'DW', min: unit, max: hundred };
    case 'refuel':
      return { kind: 'refuel', tank: 'STL', source: 'local', min: hundred, max: capacity };
    case 'unload-fuel':
      return { kind: 'unload-fuel', tank: 'STL', min: unit, max: { mode: 'all' } };
    case 'wait':
      return { kind: 'wait', amount: 1, unit: 'minutes' };
    case 'unload-all':
      return { kind: 'unload-all' };
    default:
      return step;
  }
}

function addedStepClicks(step: RouteStep) {
  return stepsEqual(newStepLike(step), step) ? 1 : 2;
}

// ACT presses the ops take: the save after an add is counted with the add.
export function opClicks(op: RouteOp, wanted: RouteSpec): number {
  if (op.kind === 'add-stop') {
    const stop = wanted.stops[op.stop];
    return 1 + (flightDiffers(newStop, stop) ? 1 : 0) + sumBy(stop.steps, addedStepClicks);
  }
  if (op.kind === 'add-step') {
    return addedStepClicks(wanted.stops[op.stop].steps[op.step]);
  }
  return 1;
}

export function routeClicks(ops: readonly RouteOp[], wanted: RouteSpec): number {
  return sumBy([...ops], op => opClicks(op, wanted));
}

function flightText(changes: ReturnType<typeof flightChanges>) {
  const parts: string[] = [];
  if (changes.fuelUsage !== undefined) {
    parts.push(`fuel ${percent(changes.fuelUsage)}%`);
  }
  if (changes.reactorUsage !== undefined) {
    parts.push(`reactor ${percent(changes.reactorUsage)}%`);
  }
  if (changes.gateway !== undefined) {
    parts.push(changes.gateway ? 'gateways on' : 'gateways off');
  }
  if (changes.ftlPreference !== undefined) {
    parts.push(ftlPreferenceLabel(changes.ftlPreference));
  }
  return parts.join(', ');
}

// The text of the option in the game's Route preferences select.
export function ftlPreferenceLabel(preference: string) {
  return preference === 'LEAST_JUMPS' ? 'least jumps' : 'shortest FTL route';
}

// One line for the change list, the ACT status, and the log.
export function opText(op: RouteOp, current: GameRoute, wanted: RouteSpec): string {
  const place = 'stop' in op ? `stop ${op.stop + 1} ${wanted.stops[op.stop].query}` : '';
  switch (op.kind) {
    case 'add-stop':
      return `Add ${place} (${wanted.stops[op.stop].steps.length} steps)`;
    case 'delete-stop': {
      const at = current.stops.findIndex(stop => stop.id === op.stopId);
      const stop = current.stops[at];
      return `Delete waypoint ${at + 1} ${stop?.query ?? ''} and its ${stop?.steps.length ?? 0} steps`;
    }
    case 'order-stops':
      return 'Reorder the waypoints';
    case 'edit-flight': {
      const have = current.stops.find(stop => stop.id === op.stopId);
      return `Set ${flightText(flightChanges(have ?? {}, wanted.stops[op.stop]))} at ${place}`;
    }
    case 'add-step':
      return `Add ${stepSummary(wanted.stops[op.stop].steps[op.step])} at ${place}`;
    case 'edit-step': {
      const before = findStep(current, op.stopId, op.stepId);
      const after = wanted.stops[op.stop].steps[op.step];
      return `Change ${before === undefined ? 'step' : stepSummary(before)} to ${stepSummary(after)} at ${place}`;
    }
    case 'delete-step': {
      const before = findStep(current, op.stopId, op.stepId);
      return `Delete ${before === undefined ? 'step' : stepSummary(before)} at ${place}`;
    }
    case 'order-steps':
      return `Reorder the steps at ${place}`;
    case 'loop':
      return op.on ? 'Turn Loop on' : 'Turn Loop off';
  }
}

export function findStep(route: GameRoute, stopId: string, stepId: string) {
  return route.stops.find(stop => stop.id === stopId)?.steps.find(step => step.id === stepId);
}

export function changeLines(current: GameRoute, wanted: RouteSpec): string[] {
  const ops = routeOps(current, wanted);
  if (ops.length === 0) {
    return ['The game route already matches. Nothing to change.'];
  }
  const clicks = routeClicks(ops, wanted);
  return [
    `${ops.length} ${ops.length === 1 ? 'change' : 'changes'}, about ${clicks} ACT ${clicks === 1 ? 'press' : 'presses'}`,
    ...ops.map(op => opText(op, current, wanted)),
  ];
}
