import { describe, expect, it } from 'vitest';
import type { GameRoute, GameStop } from './game-route';
import {
  changeLines,
  linkRoute,
  matchSteps,
  routeClicks,
  routeOps,
  stepsEqual,
  type RouteOp,
} from './route-diff';
import type { LoadStep, RouteSpec, RouteStep, RouteStop } from './route-spec';

let ids = 0;

function load(ticker: string, amount: number, extra: Partial<LoadStep> = {}): RouteStep {
  const limit = { mode: 'units' as const, amount };
  return { kind: 'load', ticker, min: limit, max: limit, retain: 0, target: 'both', ...extra };
}

const unloadAll: RouteStep = { kind: 'unload-all', target: 'both' };

function gameStop(query: string, steps: RouteStep[]): GameStop {
  return {
    id: `w${++ids}`,
    query,
    places: [query, `${query} name`],
    steps: steps.map(step => ({ ...step, id: `s${++ids}` })),
    fuelUsage: 0.25,
    reactorUsage: 0.5,
    gateway: true,
    ftlPreference: 'LEAST_JUMPS',
  };
}

function route(...stops: GameStop[]): GameRoute {
  return { stops, loop: false };
}

function wantedFrom(current: GameRoute): RouteSpec {
  return {
    loop: current.loop,
    stops: current.stops.map(stop => ({
      query: stop.query,
      steps: stop.steps.map(step => ({ ...step, id: undefined })),
    })),
  };
}

// What the game does for one op, with its default values on a new step or waypoint.
function play(current: GameRoute, wanted: RouteSpec, op: RouteOp): GameRoute {
  const next = structuredClone(current);
  const stop = 'stopId' in op ? next.stops.find(x => x.id === op.stopId) : undefined;
  // The server moves the named item to its place in the sent order, and nothing else.
  const move = <T extends { id: string }>(items: T[], id: string, order: string[]) => {
    const rest = items.filter(x => x.id !== id);
    rest.splice(order.indexOf(id), 0, items.find(x => x.id === id)!);
    return rest;
  };
  switch (op.kind) {
    case 'add-stop': {
      const added = gameStop(wanted.stops[op.stop].query, []);
      next.stops.push(added);
      wanted.stops[op.stop].id = added.id;
      break;
    }
    case 'delete-stop':
      next.stops = next.stops.filter(x => x.id !== op.stopId);
      break;
    case 'move-stop':
      next.stops = move(next.stops, op.movedId, op.ids);
      break;
    case 'edit-flight': {
      const { fuelUsage, reactorUsage, gateway, ftlPreference } = wanted.stops[op.stop];
      const flight = { fuelUsage, reactorUsage, gateway, ftlPreference };
      Object.assign(
        stop!,
        Object.fromEntries(Object.entries(flight).filter(x => x[1] !== undefined)),
      );
      break;
    }
    case 'add-step': {
      const step = wanted.stops[op.stop].steps[op.step];
      const id = `s${++ids}`;
      const fresh = step.kind === 'load' ? load('DW', 1) : step;
      stop!.steps.push({ ...fresh, id });
      step.id = id;
      break;
    }
    case 'edit-step': {
      const at = stop!.steps.findIndex(x => x.id === op.stepId);
      stop!.steps[at] = { ...wanted.stops[op.stop].steps[op.step], id: op.stepId };
      break;
    }
    case 'delete-step':
      stop!.steps = stop!.steps.filter(x => x.id !== op.stepId);
      break;
    case 'move-step':
      stop!.steps = move(stop!.steps, op.movedId, op.ids);
      break;
    case 'loop':
      next.loop = op.on;
  }
  return next;
}

// Runs the edit the way route-apply does: one op, then a new diff. Returns the ops played.
function converge(start: GameRoute, spec: RouteSpec) {
  const wanted = linkRoute(start, spec);
  let current = start;
  const played: RouteOp[] = [];
  for (let ops = routeOps(current, wanted); ops.length > 0; ops = routeOps(current, wanted)) {
    played.push(ops[0]);
    expect(played.length).toBeLessThan(300);
    current = play(current, wanted, ops[0]);
  }
  expect(current.stops.map(x => x.query)).toEqual(spec.stops.map(x => x.query));
  for (const [i, stop] of current.stops.entries()) {
    expect(stop.steps).toHaveLength(spec.stops[i].steps.length);
    for (const [j, step] of stop.steps.entries()) {
      expect(stepsEqual(step, spec.stops[i].steps[j])).toBe(true);
    }
  }
  return played.map(op => op.kind);
}

describe('route edits', () => {
  it('leaves a route that already matches alone', () => {
    const current = route(gameStop('ANT', [load('RAT', 5), unloadAll]), gameStop('B1', []));
    expect(converge(current, wantedFrom(current))).toEqual([]);
    expect(changeLines(current, linkRoute(current, wantedFrom(current)))).toEqual([
      'The game route already matches. Nothing to change.',
    ]);
  });

  it('saves one step when one amount or store choice changes', () => {
    const current = route(gameStop('ANT', [load('RAT', 5), load('DW', 9)]));
    const wanted = wantedFrom(current);
    wanted.stops[0].steps[1] = load('DW', 12);
    expect(converge(current, wanted)).toEqual(['edit-step']);
    wanted.stops[0].steps[1] = load('DW', 9, { target: 'warehouse' });
    expect(converge(current, wanted)).toEqual(['edit-step']);
  });

  it('reads an absent store choice and retain as the game default', () => {
    const current = route(gameStop('ANT', [load('RAT', 5)]));
    const wanted = wantedFrom(current);
    wanted.stops[0].steps[0] = load('RAT', 5, { target: undefined, retain: undefined });
    expect(converge(current, wanted)).toEqual([]);
  });

  it('moves the fewest steps it can', () => {
    const current = route(gameStop('ANT', [load('A', 1), load('B', 1), load('C', 1)]));
    const wanted = wantedFrom(current);
    wanted.stops[0].steps.push(wanted.stops[0].steps.shift()!);
    expect(converge(current, wanted)).toEqual(['move-step']);
    wanted.stops[0].steps.reverse();
    expect(converge(current, wanted)).toEqual(['move-step']);
  });

  it('reuses a step that is going away for a new one of its kind', () => {
    const current = route(gameStop('ANT', [load('A', 1), load('B', 1)]));
    const wanted = wantedFrom(current);
    wanted.stops[0].steps[0] = load('C', 7);
    expect(converge(current, wanted)).toEqual(['edit-step']);
  });

  it('deletes a dropped base and keeps the others untouched', () => {
    const current = route(gameStop('ANT', [load('A', 1)]), gameStop('B1', []), gameStop('B2', []));
    const wanted = wantedFrom(current);
    wanted.stops.splice(1, 1);
    expect(converge(current, wanted)).toEqual(['delete-stop']);
  });

  it('adds a base in the middle, then moves it into place', () => {
    const current = route(gameStop('ANT', []), gameStop('B2', []));
    const wanted = wantedFrom(current);
    wanted.stops.splice(1, 0, { query: 'B1', steps: [load('A', 3), unloadAll] });
    expect(converge(current, wanted)).toEqual([
      'add-stop',
      'move-stop',
      'add-step',
      'edit-step',
      'add-step',
    ]);
  });

  it('pairs repeated visits with the visit that looks the same', () => {
    const current = route(
      gameStop('ANT', [load('A', 1)]),
      gameStop('B1', []),
      gameStop('ANT', [load('B', 2), load('C', 3)]),
      gameStop('B2', []),
    );
    const wanted = wantedFrom(current);
    wanted.stops.splice(0, 2);
    expect(converge(current, wanted)).toEqual(['delete-stop', 'delete-stop']);
  });

  it('matches a stop by the name of its place too', () => {
    const current = route(gameStop('ANT', []));
    const wanted: RouteSpec = { stops: [{ query: 'ant name', steps: [] }] };
    expect(routeOps(current, linkRoute(current, wanted))).toEqual([]);
  });

  it('changes only the flight settings the plan names, to the whole percent', () => {
    const current = route(gameStop('ANT', []));
    const wanted = wantedFrom(current);
    wanted.stops[0].fuelUsage = 0.2504;
    expect(converge(current, wanted)).toEqual([]);
    wanted.stops[0].gateway = false;
    expect(converge(current, wanted)).toEqual(['edit-flight']);
    wanted.loop = true;
    expect(converge(current, wanted)).toEqual(['edit-flight', 'loop']);
  });

  it('reaches any target from any start', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const someSteps = () =>
      Array.from({ length: random(6) }, () =>
        random(4) === 0 ? unloadAll : load('ABCD'[random(4)], random(3) + 1),
      );
    for (let i = 0; i < 200; i++) {
      const stops = (n: number) =>
        Array.from({ length: n }, () => ({
          query: ['ANT', 'B1', 'B2', 'B3'][random(4)],
          steps: someSteps(),
        }));
      const start = route(...stops(1 + random(4)).map(x => gameStop(x.query, x.steps)));
      converge(start, { stops: stops(1 + random(5)) as RouteStop[] });
    }
  });
});

describe('matchSteps', () => {
  it('never gives one game step to two wanted steps', () => {
    const matched = matchSteps([load('A', 1)], [load('A', 1), load('A', 1)]);
    expect(matched).toEqual([0, undefined]);
  });
});

describe('press count', () => {
  it('counts a save for each new step that does not keep the game defaults', () => {
    const current = route(gameStop('ANT', []));
    const wanted = wantedFrom(current);
    wanted.stops[0].steps = [load('A', 3), unloadAll];
    wanted.stops.push({ query: 'B1', steps: [load('A', 3)] });
    const linked = linkRoute(current, wanted);
    // New stop 1 and its load 2, load 2, unload all 1.
    expect(routeClicks(routeOps(current, linked), linked)).toBe(6);
  });
});
