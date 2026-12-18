import { describe, expect, it } from 'vitest';
import {
  parseRouteId,
  parseRoutePayload,
  parseRouteSpec,
  parseRouteStep,
  routeSummaryLines,
  isUnloadAllStep,
  stepCommandLabel,
  stepSummary,
} from './route-spec';

const twoStops = `ZV-307d
ANT | load DW 1 100
`;

describe('parseRouteSpec', () => {
  it('requires two stops', () => {
    expect(parseRouteSpec('ZV-307d').ok).toBe(false);
    expect(parseRouteSpec('').ok).toBe(false);
  });

  it('parses a stop list with load, unload, wait, and refuel', () => {
    const parsed = parseRouteSpec(`# comment
ZV-307d
ANT | load DW 1 100
ZV-759c | unload DW 1 all
OT-580 | wait 1 minutes
AI1 | refuel STL local 100 capacity
`);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.spec.stops).toHaveLength(5);
    expect(parsed.spec.stops[1].steps[0]).toEqual({
      kind: 'load',
      ticker: 'DW',
      min: { mode: 'units', amount: 1 },
      max: { mode: 'units', amount: 100 },
    });
    expect(parsed.spec.stops[2].steps[0]).toMatchObject({ kind: 'unload', ticker: 'DW' });
    expect(parsed.spec.stops[3].steps[0]).toEqual({ kind: 'wait', amount: 1, unit: 'minutes' });
    expect(parsed.spec.stops[4].steps[0]).toMatchObject({
      kind: 'refuel',
      tank: 'STL',
      source: 'local',
    });
  });

  it('rejects capacity on unload and all on load', () => {
    expect(parseRouteSpec(`${twoStops}X | unload DW capacity 1`).ok).toBe(false);
    expect(parseRouteSpec(`A\nB | load DW all 1`).ok).toBe(false);
  });
});

describe('parseRouteId', () => {
  it('allows a blank id', () => {
    expect(parseRouteId('  ')).toEqual({ ok: true });
  });

  it('accepts a route id and rejects anything else', () => {
    expect(parseRouteId('rt-suul-0521')).toEqual({ ok: true, id: 'RT-SUUL-0521' });
    expect(parseRouteId('ANT').ok).toBe(false);
  });
});

describe('routeSummaryLines', () => {
  it('spells out every waypoint setting and step', () => {
    const lines = routeSummaryLines(
      {
        stops: [
          {
            query: 'Antares Station',
            fuelUsage: 1,
            reactorUsage: 30,
            steps: [
              { kind: 'unload', ticker: 'DW', min: { mode: 'all' }, max: { mode: 'all' } },
              {
                kind: 'load',
                ticker: 'RAT',
                min: { mode: 'units', amount: 120 },
                max: { mode: 'units', amount: 120 },
              },
            ],
          },
          {
            query: 'Deimos',
            steps: [
              {
                kind: 'load',
                ticker: 'FE',
                min: { mode: 'units', amount: 0 },
                max: { mode: 'capacity' },
              },
              {
                kind: 'refuel',
                tank: 'STL',
                source: 'local',
                min: { mode: 'capacity' },
                max: { mode: 'capacity' },
              },
            ],
          },
        ],
        loop: true,
      },
      'AVI-0008Z',
    );
    expect(lines).toEqual([
      'Stop 1: Antares Station (fuel 1%, reactor 30%)',
      'Antares Station: Unload all DW carried',
      'Antares Station: Load 120 RAT',
      'Stop 2: Deimos',
      'Deimos: Load FE (min 0, max capacity)',
      'Deimos: Refuel STL from local, capacity',
      'Loop on',
      'Assign AVI-0008Z',
    ]);
  });
});

describe('retain units', () => {
  const excess = {
    kind: 'load' as const,
    ticker: 'RAT',
    min: { mode: 'units' as const, amount: 0 },
    max: { mode: 'capacity' as const },
    retain: 120,
  };

  it('previews a retained load as load excess', () => {
    expect(stepSummary(excess)).toBe('Load excess RAT, retain 120');
    expect(stepSummary({ ...excess, retain: undefined })).toBe('Load RAT (min 0, max capacity)');
  });

  it('parses retain from text and payload', () => {
    const text = parseRouteSpec('ANT | load RAT 0 capacity retain 120\nBEN');
    expect(text.ok && text.spec.stops[0]?.steps[0]).toEqual(excess);
    expect(parseRouteSpec('ANT | load RAT 0 capacity retain x\nBEN').ok).toBe(false);
    expect(parseRouteSpec('ANT | unload RAT all all retain 1\nBEN').ok).toBe(false);
    const payload = parseRoutePayload(
      JSON.stringify({
        stops: [
          { query: 'ANT', steps: [excess] },
          { query: 'BEN', steps: [] },
        ],
      }),
    );
    expect(payload.ok && payload.spec.stops[0]?.steps[0]).toEqual(excess);
  });
});

describe('shipment steps', () => {
  it('parses load and unload shipment from text, in any case', () => {
    const text = parseRouteSpec('ANT | load shipment | Unload Shipment\nBEN | UNLOAD SHIPMENT');
    expect(text.ok && text.spec.stops[0]?.steps).toEqual([
      { kind: 'load-shipment' },
      { kind: 'unload-shipment' },
    ]);
    expect(text.ok && text.spec.stops[1]?.steps).toEqual([{ kind: 'unload-shipment' }]);
  });

  it('takes no amounts', () => {
    expect(parseRouteStep('load shipment 10').ok).toBe(false);
    expect(parseRouteStep('unload shipment all all').ok).toBe(false);
  });

  it('round-trips through the RTEXEC payload', () => {
    const payload = parseRoutePayload(
      JSON.stringify({
        stops: [
          { query: 'ANT', steps: [{ kind: 'load-shipment' }] },
          { query: 'BEN', steps: [{ kind: 'unload-shipment' }] },
        ],
      }),
    );
    expect(payload.ok && payload.spec.stops.map(x => x.steps)).toEqual([
      [{ kind: 'load-shipment' }],
      [{ kind: 'unload-shipment' }],
    ]);
  });

  it('clicks the full command label, never bare Load or Unload', () => {
    expect(stepCommandLabel({ kind: 'load-shipment' })).toBe('Load shipment');
    expect(stepCommandLabel({ kind: 'unload-shipment' })).toBe('Unload shipment');
    expect(stepSummary({ kind: 'unload-shipment' })).toBe('Unload shipments');
  });
});

describe('unload-all step', () => {
  it('clicks the Unload all command, not the per-material Unload', () => {
    expect(stepCommandLabel({ kind: 'unload-all' })).toBe('Unload all');
    expect(stepSummary({ kind: 'unload-all' })).toBe('Unload all carried');
    expect(isUnloadAllStep({ kind: 'unload-all' })).toBe(true);
    expect(
      isUnloadAllStep({ kind: 'unload', ticker: 'DW', min: { mode: 'all' }, max: { mode: 'all' } }),
    ).toBe(false);
  });

  it('round-trips through the RTEXEC payload', () => {
    const payload = parseRoutePayload(
      JSON.stringify({
        stops: [
          { query: 'ANT', steps: [{ kind: 'unload-all' }] },
          { query: 'BEN', steps: [] },
        ],
      }),
    );
    expect(payload.ok && payload.spec.stops.map(x => x.steps)).toEqual([
      [{ kind: 'unload-all' }],
      [],
    ]);
  });
});

describe('store target', () => {
  it('reads from and into at the end of a load or unload step', () => {
    expect(parseRouteStep('load DW 0 capacity retain 500 from warehouse')).toEqual({
      ok: true,
      step: {
        kind: 'load',
        ticker: 'DW',
        min: { mode: 'units', amount: 0 },
        max: { mode: 'capacity' },
        retain: 500,
        target: 'warehouse',
      },
    });
    expect(parseRouteStep('unload DW all all INTO Base')).toEqual({
      ok: true,
      step: {
        kind: 'unload',
        ticker: 'DW',
        min: { mode: 'all' },
        max: { mode: 'all' },
        target: 'base',
      },
    });
  });

  it('keeps steps without a target as before', () => {
    const parsed = parseRouteStep('unload DW all all');
    expect(parsed.ok && 'target' in parsed.step).toBe(false);
  });

  it('reads unload all, with or without a target', () => {
    expect(parseRouteStep('unload all')).toEqual({ ok: true, step: { kind: 'unload-all' } });
    expect(parseRouteStep('unload all into both')).toEqual({
      ok: true,
      step: { kind: 'unload-all', target: 'both' },
    });
    expect(parseRouteStep('unload ALL 1 2').ok && parseRouteStep('unload ALL 1 2')).toMatchObject({
      step: { kind: 'unload', ticker: 'ALL' },
    });
  });

  it('refuses a wrong word or value', () => {
    expect(parseRouteStep('load DW 1 2 into base').ok).toBe(false);
    expect(parseRouteStep('unload DW all all from base').ok).toBe(false);
    expect(parseRouteStep('unload DW all all into ship').ok).toBe(false);
    expect(parseRouteStep('unload all from base').ok).toBe(false);
    expect(parseRouteStep('unload all into').ok).toBe(false);
  });

  it('shows the target in the summary', () => {
    expect(stepSummary({ kind: 'unload-all', target: 'warehouse' })).toBe(
      'Unload all carried into warehouse',
    );
    expect(
      stepSummary({
        kind: 'load',
        ticker: 'RAT',
        min: { mode: 'units', amount: 0 },
        max: { mode: 'capacity' },
        retain: 120,
        target: 'both',
      }),
    ).toBe('Load excess RAT, retain 120 from base and warehouse');
  });

  it('carries the target through the payload', () => {
    const parsed = parseRoutePayload(
      JSON.stringify({
        stops: [
          {
            query: 'ANT',
            steps: [
              {
                kind: 'load',
                ticker: 'DW',
                min: { mode: 'units', amount: 0 },
                max: { mode: 'capacity' },
                target: 'warehouse',
              },
            ],
          },
          {
            query: 'ZV-759c',
            steps: [
              {
                kind: 'unload',
                ticker: 'DW',
                min: { mode: 'all' },
                max: { mode: 'all' },
                target: 'base',
              },
              { kind: 'unload-all', target: 'base' },
            ],
          },
        ],
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.spec.stops.flatMap(x => x.steps).map(x => 'target' in x && x.target)).toEqual([
      'warehouse',
      'base',
      'base',
    ]);
  });

  it('refuses an unknown target in the payload', () => {
    const parsed = parseRoutePayload(
      JSON.stringify({
        stops: [
          { query: 'ANT', steps: [{ kind: 'unload-all', target: 'ship' }] },
          { query: 'ZV-759c', steps: [] },
        ],
      }),
    );
    expect(parsed).toEqual({
      ok: false,
      error: 'Route payload target must be base, warehouse, or both',
    });
  });
});
