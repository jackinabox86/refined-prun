import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@src/utils/dayjs';
import { describeDepartures, type RestockMaterialLog } from '@src/features/XIT/ROUTE/restock-log';
import { restockPackage } from '@src/features/XIT/ROUTE/restock-package';
import {
  keepRestockSnapshot,
  keptRestockSnapshot,
  takeRestockSnapshot,
} from '@src/features/XIT/ROUTE/restock-snapshot';
import { originRows } from '@src/features/XIT/ROUTE/route-origins';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { userData } from '@src/store/user-data';
import { sumBy } from '@src/utils/sum-by';

vi.mock('@src/infrastructure/shell/config', () => ({ default: {} }));
vi.mock('@src/infrastructure/fio/cx', () => ({ getPrice: () => undefined }));

const NOW = Date.UTC(2026, 11, 23, 12);
const HOUR = 3600;

const materials = ['RAT', 'DW', 'FE', 'SF', 'FF'].map(ticker => ({
  id: ticker,
  ticker,
  name: ticker,
  weight: 0.1,
  volume: 0.1,
}));
const material = (ticker: string) => materials.find(x => x.ticker === ticker)!;

const station = {
  lines: [{ type: 'STATION', entity: { id: 'ANT', naturalId: 'ANT', name: 'Antares Station' } }],
};
const planet = (id: string) => ({
  lines: [{ type: 'PLANET', entity: { id, naturalId: id, name: `Planet ${id}` } }],
});

function store(
  id: string,
  type: string,
  addressableId: string,
  capacity: number,
  items: Record<string, number> = {},
) {
  return {
    id,
    type,
    addressableId,
    name: null,
    weightLoad: 0,
    volumeLoad: 0,
    weightCapacity: capacity,
    volumeCapacity: capacity,
    items: Object.entries(items).map(([ticker, amount]) => ({
      id: ticker,
      type: 'INVENTORY',
      quantity: { amount, material: material(ticker) },
    })),
  };
}

// OT-1a makes FE, which OT-1b uses. Both eat RAT.
function seed(stock: Record<string, number>) {
  dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
  dispatch({ type: 'WORLD_MATERIAL_CATEGORIES', data: { categories: [{ id: 'c', materials }] } });
  dispatch({
    type: 'WAREHOUSE_STORAGES',
    data: { storages: [{ warehouseId: 'wh', storeId: 'cx', address: station }] },
  });
  dispatch({
    type: 'SHIP_SHIPS',
    data: {
      ships: ['S1', 'S2'].map(id => ({
        id,
        name: id,
        registration: id,
        idShipStore: `${id}-cargo`,
        idStlFuelStore: `${id}-stl`,
        idFtlFuelStore: `${id}-ftl`,
        flightId: null,
        address: station,
      })),
    },
  });
  dispatch({
    type: 'STORAGE_STORAGES',
    data: {
      stores: [
        store('cx', 'WAREHOUSE_STORE', 'wh', 1000, stock),
        ...['S1', 'S2'].flatMap(id => [
          store(`${id}-cargo`, 'SHIP_STORE', id, 500),
          store(`${id}-stl`, 'STL_FUEL_STORE', id, 100),
          store(`${id}-ftl`, 'FTL_FUEL_STORE', id, 50),
        ]),
      ],
    },
  });
  const sites = ['OT-1a', 'OT-1b'];
  dispatch({
    type: 'SITE_SITES',
    data: {
      sites: sites.map(id => ({
        siteId: id,
        address: planet(id),
        platforms: [],
        buildOptions: {},
      })),
    },
  });
  const amount = (ticker: string, value: number) => ({ amount: value, material: material(ticker) });
  for (const id of sites) {
    dispatch({
      type: 'WORKFORCE_WORKFORCES',
      data: {
        address: planet(id),
        siteId: id,
        workforces: [
          {
            population: 100,
            capacity: 100,
            needs: [{ material: material('RAT'), unitsPerInterval: 7.3, remainingAllocation: 0 }],
          },
        ],
      },
    });
    dispatch({
      type: 'PRODUCTION_SITE_PRODUCTION_LINES',
      data: {
        siteId: id,
        productionLines: [
          {
            id: `line-${id}`,
            siteId: id,
            capacity: 1,
            orders: [
              {
                id: `order-${id}`,
                started: null,
                recurring: false,
                duration: { millis: 24 * HOUR * 1000 },
                inputs: id === 'OT-1a' ? [amount('DW', 4)] : [amount('FE', 5.5)],
                outputs: id === 'OT-1a' ? [amount('FE', 3)] : [],
              },
            ],
          },
        ],
      },
    });
  }
}

const cx = (key?: string): UserData.ShippingRouteStop => ({ kind: 'cx', id: 'AI1', key });
const base = (id: string, extra = {}): UserData.ShippingRouteStop => ({
  kind: 'base',
  id,
  ...extra,
});

function route(id: string, stops: UserData.ShippingRouteStop[], extra = {}) {
  const legs = stops.map(() => ({ ok: true, seconds: 14 * HOUR, stl: 300, ftl: 200 }));
  return { id, name: id, stops, ship: 'S1', legs, ...extra } as UserData.ShippingRoute;
}

function execution(shipId: string, stops: string[], extra = {}) {
  return {
    shipId,
    state: 'RUNNING_STEPS',
    waypointIndex: 0,
    stepIndex: 0,
    flightId: null,
    stepStartedAt: null,
    stepEndsAt: null,
    route: {
      id: `rt-${shipId}`,
      naturalId: `RT-${shipId}`,
      name: null,
      repeats: true,
      waypoints: stops.map((id, i) => ({
        id: `${i}`,
        destination: id === 'ANT' ? station : planet(id),
        steps: [{ id: `${i}-0`, type: i === 0 || id === 'ANT' ? 'LOAD' : 'UNLOAD' }],
      })),
    },
    ...extra,
  };
}

function partsOf(log: RestockMaterialLog) {
  return log.runs.flatMap(run => run.departures.flatMap(group => group.parts));
}

// Every level of the log sums to the one above it, down to the bill.
function expectAddsUp(log: readonly RestockMaterialLog[], bill: Record<string, number>) {
  expect(Object.fromEntries(log.map(x => [x.ticker, x.need]))).toEqual(bill);
  for (const line of log) {
    expect(sumBy(line.runs, x => x.total)).toBeCloseTo(line.need, 6);
    for (const run of line.runs) {
      const loads = sumBy(run.departures, x => x.each * x.times.length);
      expect(loads + run.rounding).toBeCloseTo(run.total, 6);
      for (const group of run.departures) {
        expect(sumBy(group.parts, x => x.amount)).toBeCloseTo(group.each, 6);
      }
    }
    expect(partsOf(line).map(x => x.label)).not.toContain('Not explained');
  }
}

beforeEach(() => {
  userData.settings.routeSupply.days = 7;
  seed({ RAT: 30, DW: 100000 });
});

afterEach(() => {
  userData.routes = [];
  dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
});

const loop = ['OT-1a', 'OT-1b'];
const scenarios: [string, () => void][] = [
  [
    'a route no ship runs',
    () => (userData.routes = [route('idle', [cx(), base('OT-1a'), base('OT-1b')])]),
  ],
  [
    'a ship loading now',
    () => {
      userData.routes = [route('loading', [cx(), base('OT-1a'), base('OT-1b')])];
      dispatch({ type: 'SHIP_ROUTES_EXECUTION', data: execution('S1', ['ANT', ...loop]) });
    },
  ],
  [
    'two ships on their way round',
    () => {
      userData.routes = [route('out', [cx(), base('OT-1a'), base('OT-1b')])];
      for (const id of ['S1', 'S2']) {
        dispatch({
          type: 'SHIP_ROUTES_EXECUTION',
          data: execution(id, ['ANT', ...loop], { state: 'FLYING', waypointIndex: 1 }),
        });
      }
    },
  ],
  [
    'a second origin visit still ahead in the lap',
    () => {
      userData.routes = [route('twice', [cx(), base('OT-1a'), cx('again'), base('OT-1b')])];
      dispatch({
        type: 'SHIP_ROUTES_EXECUTION',
        data: execution('S1', ['ANT', 'OT-1a', 'ANT', 'OT-1b'], {
          state: 'FLYING',
          waypointIndex: 1,
        }),
      });
    },
  ],
  [
    'an unknown lap time',
    () => {
      userData.routes = [route('untimed', [cx(), base('OT-1a'), base('OT-1b')], { legs: [] })];
      dispatch({ type: 'SHIP_ROUTES_EXECUTION', data: execution('S1', ['ANT', ...loop]) });
    },
  ],
  [
    'laps shorter than a day',
    () => {
      const legs = [1, 2, 3].map(() => ({ ok: true, seconds: 4 * HOUR, stl: 10, ftl: 10 }));
      userData.routes = [route('quick', [cx(), base('OT-1a'), base('OT-1b')], { legs })];
      dispatch({ type: 'SHIP_ROUTES_EXECUTION', data: execution('S1', ['ANT', ...loop]) });
    },
  ],
  [
    'a fractional set delivery next to another route',
    () =>
      (userData.routes = [
        route('set', [cx(), base('OT-1a', { supply: { RAT: 2.25, SF: 40 } })]),
        route('daily', [cx(), base('OT-1b', { materialFilter: 'Workforce' })], { days: 0.4 }),
      ]),
  ],
];

describe('restock log', () => {
  it.each(scenarios)('adds up to the bill for %s', (_, setup) => {
    setup();
    const origin = takeRestockSnapshot(NOW).origins[0]!;
    expect(Object.keys(origin.materials).length).toBeGreaterThan(0);
    expect(origin.materials).toEqual(originRows(NOW)[0]!.restock);
    expectAddsUp(origin.log, origin.materials);
    // The restock window's package buys the same bill.
    expect(restockPackage([origin]).groups[0]!.materials).toEqual(
      Object.fromEntries(origin.log.map(x => [x.ticker, x.need])),
    );
  });

  it('names the pick-up, the refuel, and the buffer behind an amount', () => {
    scenarios[0]![1]();
    const { log } = takeRestockSnapshot(NOW).origins[0]!;
    const labels = (ticker: string) =>
      new Set(partsOf(log.find(x => x.ticker === ticker)!).map(x => x.label));
    expect(labels('FE')).toEqual(
      new Set(['Delivery to Planet OT-1b', 'Picked up at Planet OT-1a', 'Pick-up safety']),
    );
    expect(labels('SF')).toContain('Tank refill');
    expect(labels('SF')).toContain('Fuel buffer');
  });

  it('takes the warehouse stock off the bill, down to nothing', () => {
    scenarios[0]![1]();
    const { log } = takeRestockSnapshot(NOW).origins[0]!;
    const rat = log.find(x => x.ticker === 'RAT')!;
    expect(rat.stock).toBe(30);
    expect(rat.buy).toBe(rat.need - 30);
    expect(log.find(x => x.ticker === 'DW')!.buy).toBe(0);
  });

  it('merges equal top-ups and says what each departure is for', () => {
    scenarios[1]![1]();
    const { log } = takeRestockSnapshot(NOW).origins[0]!;
    const [first, second, ...rest] = log.find(x => x.ticker === 'RAT')!.runs[0]!.departures;
    expect(first!.reason).toBe('loading');
    expect(second!.reason).toBe('topUp');
    expect(second!.times.length).toBeGreaterThan(1);
    expect(rest).toEqual([]);
    expect(describeDepartures(second!)).toContain('Replaces 1.49 days of use');
  });

  it('bills a repeat departure for the lap alone, and a full load for a full day', () => {
    // A 10-hour lap at the 85% leg factor. Each base eats 7.3 RAT a day.
    const seconds = (10 * HOUR) / 3 / 0.85;
    const legs = [1, 2, 3].map(() => ({ ok: true, seconds, stl: 10, ftl: 10 }));
    userData.routes = [route('short', [cx(), base('OT-1a'), base('OT-1b')], { legs, days: 0.5 })];
    dispatch({ type: 'SHIP_ROUTES_EXECUTION', data: execution('S1', ['ANT', ...loop]) });
    const { log } = takeRestockSnapshot(NOW).origins[0]!;
    const [first, second] = log.find(x => x.ticker === 'RAT')!.runs[0]!.departures;
    // Each base gets ceil(7.3 + 1), although the supply days are only 0.5.
    expect(first!.each).toBe(18);
    expect(first!.parts[0]!.detail).toContain('a full day of workforce use');
    // Each base gets ceil(7.3 * 10 / 24 + 1).
    expect(second!.each).toBe(10);
    expect(second!.parts[0]!.detail).not.toContain('full day');
  });

  it('lists a one-way route as not on the bill', () => {
    userData.routes = [route('once', [cx(), base('OT-1a')], { loop: false })];
    const origin = takeRestockSnapshot(NOW).origins[0]!;
    expect(origin.log).toEqual([]);
    expect(origin.skipped.map(x => [x.name, x.reason])).toEqual([
      ['once', 'a one-way route buys its own load when it is assigned'],
    ]);
  });

  it('keeps the bill a restock window took after the inputs change', () => {
    scenarios[0]![1]();
    const snapshot = takeRestockSnapshot(NOW, 'AI1');
    const id = keepRestockSnapshot(snapshot);
    userData.settings.routeSupply.days = 1;
    expect(keptRestockSnapshot(id)).toBe(snapshot);
    expect(takeRestockSnapshot(NOW, 'AI1').origins[0]!.materials).not.toEqual(
      snapshot.origins[0]!.materials,
    );
    expect(takeRestockSnapshot(NOW, 'CI1').origins).toEqual([]);
  });
});
