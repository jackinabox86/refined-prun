import { describe, expect, it } from 'vitest';
import { readGameRoute } from './game-route';
import { linkRoute, routeOps } from './route-diff';

function gameRoute(steps: object[]): PrunApi.ShipRoute {
  return {
    naturalId: 'RT-TEST-0001',
    repeats: true,
    waypoints: [
      {
        id: 'w1',
        destination: {
          lines: [
            { type: 'SYSTEM', entity: { id: 'x', naturalId: 'ZV-307', name: 'Antares I' } },
            { type: 'STATION', entity: { id: 'y', naturalId: 'ANT', name: 'Antares Station' } },
          ],
        },
        fuelUsageFactor: 0.25,
        reactorUsageFactor: 0.5,
        preferences: { ftlPreference: 'LEAST_JUMPS', useGateways: true },
        steps,
      },
    ],
  } as unknown as PrunApi.ShipRoute;
}

const units = (amount: number) => ({ type: 'ABSOLUTE', units: amount });
const capacity = { type: 'CAPACITY' };
const material = { ticker: 'RAT' };

describe('readGameRoute', () => {
  it('reads every step type the game has', () => {
    const read = readGameRoute(
      gameRoute([
        {
          id: '1',
          type: 'LOAD',
          material,
          minimum: units(2),
          maximum: capacity,
          retain: 4,
          stores: 'WAREHOUSE',
        },
        { id: '2', type: 'UNLOAD', material, minimum: units(0), maximum: capacity, stores: 'BASE' },
        { id: '3', type: 'UNLOAD_ALL', stores: 'BASE_AND_WAREHOUSE' },
        {
          id: '4',
          type: 'REFUEL',
          fuel: 'STL',
          source: 'LOCAL_STORE',
          minimum: capacity,
          maximum: capacity,
        },
        { id: '5', type: 'UNLOAD_FUEL', fuel: 'FTL', minimum: units(1), maximum: capacity },
        { id: '6', type: 'WAIT', amount: 3, unit: 'HOURS' },
        { id: '7', type: 'LOAD_SHIPMENT' },
        { id: '8', type: 'UNLOAD_SHIPMENT' },
      ]),
    );
    expect(read?.loop).toBe(true);
    expect(read?.stops[0].places).toEqual(['ANT', 'Antares Station']);
    expect(read?.stops[0].steps).toEqual([
      {
        id: '1',
        kind: 'load',
        ticker: 'RAT',
        min: { mode: 'units', amount: 2 },
        max: { mode: 'capacity' },
        retain: 4,
        target: 'warehouse',
      },
      {
        id: '2',
        kind: 'unload',
        ticker: 'RAT',
        min: { mode: 'units', amount: 0 },
        max: { mode: 'all' },
        target: 'base',
      },
      { id: '3', kind: 'unload-all', target: 'both' },
      {
        id: '4',
        kind: 'refuel',
        tank: 'STL',
        source: 'local',
        min: { mode: 'capacity' },
        max: { mode: 'capacity' },
      },
      {
        id: '5',
        kind: 'unload-fuel',
        tank: 'FTL',
        min: { mode: 'units', amount: 1 },
        max: { mode: 'all' },
      },
      { id: '6', kind: 'wait', amount: 3, unit: 'hours' },
      { id: '7', kind: 'load-shipment' },
      { id: '8', kind: 'unload-shipment' },
    ]);
    expect(routeOps(read!, linkRoute(read!, read!))).toEqual([]);
  });

  // Skipping the step instead would leave it out of the plan, and the edit would delete it.
  it('refuses a route with a step it cannot read', () => {
    expect(readGameRoute(gameRoute([{ id: '1', type: 'DANCE' }]))).toBeUndefined();
    const stores = { id: '1', type: 'UNLOAD_ALL', stores: 'MOON' };
    expect(readGameRoute(gameRoute([stores]))).toBeUndefined();
  });
});
