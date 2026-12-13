import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { Logger } from '@src/features/XIT/ACT/runner/logger';
import { StepGenerator } from '@src/features/XIT/ACT/runner/step-generator';
import { routeStockShortfall } from '@src/features/XIT/ROUTE/route-stock-guard';
import '@src/features/XIT/ACT/actions/cx-buy/cx-buy';
import '@src/features/XIT/ACT/actions/mtra/mtra';
import '@src/features/XIT/ACT/actions/refuel/refuel';
import '@src/features/XIT/ACT/material-groups/manual/manual';

const { reserve } = vi.hoisted(() => ({ reserve: {} as Record<string, number> }));

vi.mock('@src/infrastructure/shell/config', () => ({ default: {} }));
vi.mock('@src/infrastructure/fio/cx', () => ({ getPrice: () => undefined }));
vi.mock('@src/infrastructure/prun-api/data/screens', () => ({ screensStore: {} }));
vi.mock('@src/infrastructure/prun-ui/buffers', () => ({ showBuffer: vi.fn() }));
vi.mock('@src/features/XIT/ROUTE/cx-route-reserve', () => ({
  cxRouteReserve: () => ({ AI1: reserve }),
}));

interface Step {
  type: string;
  to: string;
  ticker: string;
  amount: number;
  routeHeld?: number;
}

const station = {
  lines: [{ type: 'STATION', entity: { id: 'ANT', naturalId: 'ANT', name: 'Antares Station' } }],
};

const materials = ['H2O', 'RAT', 'SF', 'FF'].map(ticker => ({
  id: ticker,
  ticker,
  name: ticker,
  weight: 1,
  volume: 1,
}));

function store(id: string, type: string, addressableId: string, items: Record<string, number>) {
  return {
    id,
    type,
    addressableId,
    name: null,
    weightLoad: 0,
    volumeLoad: 0,
    weightCapacity: 100,
    volumeCapacity: 100,
    items: Object.entries(items).map(([ticker, amount]) => ({
      id: ticker,
      type: 'INVENTORY',
      quantity: { amount, material: materials.find(x => x.ticker === ticker)! },
    })),
  };
}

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
      ships: ['3kA', '2kB'].map(name => ({
        id: name,
        name,
        idShipStore: `${name}-cargo`,
        idStlFuelStore: `${name}-stl`,
        idFtlFuelStore: `${name}-ftl`,
        flightId: null,
        address: station,
      })),
    },
  });
  dispatch({
    type: 'STORAGE_STORAGES',
    data: {
      stores: [
        store('cx', 'WAREHOUSE_STORE', 'wh', stock),
        store('3kA-cargo', 'SHIP_STORE', '3kA', {}),
        store('2kB-cargo', 'SHIP_STORE', '2kB', {}),
        store('3kA-stl', 'STL_FUEL_STORE', '3kA', {}),
      ],
    },
  });
}

function load(ship: string, group: string): UserData.ActionData {
  return {
    type: 'MTRA',
    name: `Load ${ship}`,
    group,
    origin: 'Antares Station Warehouse',
    dest: `${ship} Cargo`,
    noSfc: true,
  };
}

async function generate(
  groups: Record<string, Record<string, number>>,
  actions: UserData.ActionData[],
) {
  const lines: string[] = [];
  const log = new Logger((_, message) => lines.push(String(message)));
  const { steps, fail } = await new StepGenerator({ log, onStatusChanged: () => {} }).generateSteps(
    {
      global: { name: 'Dispatch' },
      groups: Object.entries(groups).map(([name, materials]) => ({
        type: 'Manual',
        name,
        materials,
      })),
      actions,
    },
    { actions: [], materialGroups: [] },
    true,
  );
  expect(fail, lines.join('\n')).toBe(false);
  return { steps: steps as Step[], lines };
}

// Runs the buys and the transfers on the CX stock and returns every route stock
// warning the transfers would show, as MTRA_TRANSFER asks for them.
function run(steps: Step[], stock: Record<string, number>, skipBuys = false) {
  const left = { ...stock };
  const warnings: { ticker: string; held: number; left: number }[] = [];
  for (const step of steps) {
    if (step.type === 'CXPO_BUY' && !skipBuys) {
      left[step.ticker] = (left[step.ticker] ?? 0) + step.amount;
    }
    if (step.type === 'MTRA_TRANSFER') {
      const take = { [step.ticker]: step.amount };
      const origin = store('cx', 'WAREHOUSE_STORE', 'wh', left) as unknown as PrunApi.Store;
      const held = { [step.ticker]: step.routeHeld! };
      warnings.push(...(routeStockShortfall(origin, take, held)?.draws ?? []));
      left[step.ticker]! -= step.amount;
    }
  }
  return { left, warnings };
}

const buy: UserData.ActionData = {
  type: 'CX Buy',
  name: 'Buy AI1',
  group: 'Buy AI1',
  exchange: 'AI1',
  useCXInv: true,
};

describe('route stock held back from an ACT package', () => {
  beforeEach(() => {
    for (const ticker of Object.keys(reserve)) {
      delete reserve[ticker];
    }
  });

  // JAC-183: the amounts the owner's DISPATCH bought and loaded on AI1.
  const loads = { 'Load 3kA': { H2O: 166, RAT: 469 }, 'Load 2kB': { RAT: 545 } };
  const loadActions = [load('3kA', 'Load 3kA'), load('2kB', 'Load 2kB')];
  const groups = { ...loads, 'Buy AI1': { H2O: 166, RAT: 1014 } };
  const stock = { H2O: 189, RAT: 3181 };

  it('replaces all it loads when the stock was already short, and does not warn', async () => {
    Object.assign(reserve, { H2O: 349, RAT: 5665 });
    seed(stock);
    const { steps, lines } = await generate(groups, [buy, ...loadActions]);
    expect(run(steps, stock)).toEqual({ left: stock, warnings: [] });
    expect(lines.filter(x => x.startsWith('Route stock is low'))).toEqual([
      'Route stock is low on AI1 (2 materials). This package will not refill it. ' +
        'Use RESTOCK in XIT ROUTEBURN.',
    ]);
  });

  it('still warns when the buys are skipped', async () => {
    Object.assign(reserve, { H2O: 349, RAT: 5665 });
    seed(stock);
    const { steps } = await generate(groups, [buy, ...loadActions]);
    expect(run(steps, stock, true).warnings).toEqual([
      { ticker: 'H2O', held: 189, left: 23 },
      { ticker: 'RAT', held: 3181, left: 2712 },
      { ticker: 'RAT', held: 3181, left: 2167 },
    ]);
  });

  it('does not count stock that a load with CX off takes', async () => {
    Object.assign(reserve, { RAT: 100 });
    seed({ RAT: 200 });
    const { steps, lines } = await generate(
      { 'Load 3kA': { RAT: 80 }, 'Load 2kB': { RAT: 70 }, 'Buy AI1': { RAT: 70 } },
      [{ ...buy, claimedCXInv: { RAT: 80 } }, ...loadActions],
    );
    expect(run(steps, { RAT: 200 })).toEqual({ left: { RAT: 100 }, warnings: [] });
    expect(lines.filter(x => x.startsWith('Route stock is low'))).toEqual([]);
  });

  it('does not count fuel that Refuel already took', async () => {
    Object.assign(reserve, { SF: 40 });
    seed({ SF: 140 });
    const { steps } = await generate({ 'Load 3kA': { SF: 50 }, 'Buy AI1': { SF: 50 } }, [
      { type: 'Refuel', name: 'Refuel', origin: 'Antares Station Warehouse', buyMissingFuel: true },
      buy,
      load('3kA', 'Load 3kA'),
    ]);
    expect(steps.filter(x => x.to === '3kA-stl').map(x => x.amount)).toEqual([100]);
    expect(run(steps, { SF: 140 })).toEqual({ left: { SF: 40 }, warnings: [] });
  });
});
