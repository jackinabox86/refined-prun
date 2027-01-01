import { describe, expect, it } from 'vitest';
import type { GameRoute } from '@src/features/XIT/RTACT/game-route';
import { linkRoute, routeOps } from '@src/features/XIT/RTACT/route-diff';
import { buildRouteEditPackage } from '@src/features/XIT/RTACT/route-package';
import { parseRoutePayload, type RouteStep } from '@src/features/XIT/RTACT/route-spec';
import { PRODUCTION_HOST } from '@src/features/XIT/RTACT/rt-host';
import {
  copyStop,
  draftFrom,
  draftSpec,
  limitText,
  newStep,
  parseLimitText,
  setStopTarget,
  stepProblem,
  stopTarget,
} from './route-edit';

function game(): GameRoute {
  const min = { mode: 'units' as const, amount: 1 };
  const max = { mode: 'units' as const, amount: 9 };
  return {
    loop: true,
    stops: [
      {
        id: 'w1',
        query: 'ANT',
        places: ['ANT'],
        fuelUsage: 0.25,
        reactorUsage: 0.5,
        gateway: true,
        ftlPreference: 'LEAST_JUMPS',
        steps: [
          { id: 's1', kind: 'load', ticker: 'RAT', min, max, retain: 0, target: 'both' },
          { id: 's2', kind: 'unload-all', target: 'both' },
          { id: 's3', kind: 'wait', amount: 1, unit: 'hours' },
        ],
      },
    ],
  };
}

const known = (ticker: string) => ticker === 'RAT';

function opsOf(change: (draft: ReturnType<typeof draftFrom>) => void) {
  const draft = draftFrom(game());
  change(draft);
  // Through the package text, as RTEXEC gets it.
  const result = buildRouteEditPackage(PRODUCTION_HOST, 'RT-TEST-0001', draftSpec(draft));
  expect(result.ok).toBe(true);
  const action = result.ok ? result.pkg.actions[0] : undefined;
  expect(action?.routeEdit).toBe(true);
  expect(action?.routeId).toBe('RT-TEST-0001');
  const parsed = parseRoutePayload(action?.routePayload ?? '');
  expect(parsed.ok).toBe(true);
  return parsed.ok ? routeOps(game(), linkRoute(game(), parsed.spec)).map(op => op.kind) : [];
}

describe('route draft', () => {
  it('has nothing to change until it is edited', () => {
    expect(opsOf(() => undefined)).toEqual([]);
  });

  it('sets the store of every load and unload at a stop', () => {
    const draft = draftFrom(game());
    expect(stopTarget(draft.stops[0])).toBe('both');
    setStopTarget(draft.stops[0], 'base');
    expect(stopTarget(draft.stops[0])).toBe('base');
    expect(opsOf(x => setStopTarget(x.stops[0], 'base'))).toEqual(['edit-step', 'edit-step']);
    (draft.stops[0].steps[1] as { target: string }).target = 'warehouse';
    expect(stopTarget(draft.stops[0])).toBeUndefined();
  });

  it('adds a copied stop instead of editing the original', () => {
    expect(opsOf(x => x.stops.push(copyStop(x.stops[0])))).toEqual(['add-stop']);
  });
});

describe('limits', () => {
  it('reads a number or the start of the mode the step allows', () => {
    expect(parseLimitText('1,200', 'load')).toEqual({ mode: 'units', amount: 1200 });
    expect(parseLimitText('c', 'load')).toEqual({ mode: 'capacity' });
    expect(parseLimitText('A', 'unload')).toEqual({ mode: 'all' });
    expect(parseLimitText('all', 'load')).toBeUndefined();
    expect(parseLimitText('c', 'unload')).toBeUndefined();
    expect(parseLimitText('-1', 'load')).toBeUndefined();
    expect(parseLimitText('', 'load')).toBeUndefined();
    expect(limitText({ mode: 'units', amount: 5 })).toBe('5');
  });
});

describe('stepProblem', () => {
  it('names what the game would not save', () => {
    const load = { ...newStep('load'), ticker: 'RAT' } as RouteStep & { kind: 'load' };
    expect(stepProblem(load, known)).toBeUndefined();
    expect(stepProblem({ ...load, ticker: '' }, known)).toBe('Enter a material ticker.');
    expect(stepProblem({ ...load, ticker: 'XX' }, known)).toBe('No material XX.');
    const low = { mode: 'units' as const, amount: 1 };
    const high = { mode: 'units' as const, amount: 2 };
    expect(stepProblem({ ...load, min: high, max: low }, known)).toBe('Maximum is below minimum.');
    expect(stepProblem({ ...load, min: { mode: 'capacity' }, max: low }, known)).toBe(
      'Maximum is below minimum.',
    );
    expect(stepProblem({ kind: 'wait', amount: 0.5, unit: 'hours' }, known)).toBe(
      'Wait needs a whole number above 0.',
    );
  });
});
