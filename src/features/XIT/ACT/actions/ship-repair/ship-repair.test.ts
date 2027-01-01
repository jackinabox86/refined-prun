import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@src/features/XIT/ACT/act-registry';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { ActionPackageConfig } from '@src/features/XIT/ACT/shared-types';
import { Logger } from '@src/features/XIT/ACT/runner/logger';
import { StepGenerator } from '@src/features/XIT/ACT/runner/step-generator';
import { shipRepairPackage } from '@src/features/XIT/ACT/actions/ship-repair/ship-repair-package';
import { getShipRows } from '@src/features/XIT/ACT/actions/ship-repair/repairable-ships';
import '@src/features/XIT/ACT/actions/ship-repair/ship-repair-action';

vi.mock('@src/infrastructure/shell/config', () => ({ default: {} }));
vi.mock('@src/infrastructure/fio/cx', () => ({ getPrice: () => undefined }));
vi.mock('@src/infrastructure/prun-api/data/screens', () => ({ screensStore: {} }));
vi.mock('@src/infrastructure/prun-ui/buffers', () => ({ showBuffer: vi.fn() }));
vi.mock('@src/features/XIT/ROUTE/cx-route-reserve', () => ({ cxRouteReserve: () => ({}) }));

function station(naturalId: string) {
  return { lines: [{ type: 'STATION', entity: { id: naturalId, naturalId, name: naturalId } }] };
}

const materials = ['LHP', 'SSC', 'MFK'].map(ticker => ({
  id: ticker,
  ticker,
  name: ticker,
  weight: 1,
  volume: 1,
}));

function amounts(items: Record<string, number>) {
  return Object.entries(items).map(([ticker, amount]) => ({
    amount,
    material: materials.find(x => x.ticker === ticker)!,
  }));
}

function ship(name: string, overrides: object = {}) {
  return {
    id: name,
    name,
    registration: `AVI-${name}`,
    idShipStore: `${name}-cargo`,
    idStlFuelStore: `${name}-stl`,
    idFtlFuelStore: `${name}-ftl`,
    flightId: null,
    address: station('ANT'),
    condition: 0.9,
    lastRepair: null,
    repairMaterials: amounts({ LHP: 5, MFK: 12 }),
    ...overrides,
  };
}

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
    items: amounts(items).map(quantity => ({
      id: quantity.material.ticker,
      type: 'INVENTORY',
      quantity,
    })),
  };
}

function seed(stock: Record<string, number>, cargo: Record<string, number> = {}) {
  dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
  dispatch({ type: 'WORLD_MATERIAL_CATEGORIES', data: { categories: [{ id: 'c', materials }] } });
  dispatch({
    type: 'COMEX_EXCHANGE_LIST',
    data: {
      exchanges: [
        { id: 'AI1', code: 'AI1', name: 'ANT', address: station('ANT') },
        { id: 'CI1', code: 'CI1', name: 'BEN', address: station('BEN') },
      ],
    },
  });
  dispatch({
    type: 'WAREHOUSE_STORAGES',
    data: {
      storages: [
        { warehouseId: 'wh', storeId: 'cx', address: station('ANT') },
        { warehouseId: 'wh-ben', storeId: 'cx-ben', address: station('BEN') },
      ],
    },
  });
  dispatch({
    type: 'SHIP_SHIPS',
    data: {
      ships: [
        ship('worn', { condition: 0.8 }),
        ship('docked'),
        ship('intact', { condition: 1 }),
        ship('flying', { flightId: 'flight' }),
        ship('elsewhere', { address: station('BEN'), condition: 0.85 }),
        ship('unhoused', { address: station('HUB') }),
      ],
    },
  });
  dispatch({
    type: 'STORAGE_STORAGES',
    data: {
      stores: [
        store('cx', 'WAREHOUSE_STORE', 'wh', stock),
        store('docked-cargo', 'SHIP_STORE', 'docked', cargo),
        store('worn-cargo', 'SHIP_STORE', 'worn', {}),
      ],
    },
  });
}

async function generate(ships?: string[]) {
  const log = vi.fn();
  const generator = new StepGenerator({ log: new Logger(log), onStatusChanged: () => {} });
  const config = {
    materialGroups: {},
    actions: { Repair: { ships } },
  } as unknown as ActionPackageConfig;
  const { steps, fail } = await generator.generateSteps(shipRepairPackage, config, false);
  return { steps, fail };
}

async function execute(shipId: string) {
  const ctx = {
    data: { shipId },
    log: new Logger(() => {}),
    setStatus: vi.fn(),
    requestTile: vi.fn(async () => undefined),
    skip: vi.fn(),
    complete: vi.fn(),
    assert: (condition: unknown, message: string) => {
      if (condition === undefined) {
        throw new Error(message);
      }
    },
  };
  await act.getActionStepInfo('SHP_REPAIR').execute(ctx as never);
  return ctx;
}

describe('ship repair at exchanges', () => {
  beforeEach(() => seed({}));

  it('lists every ship worst first and offers a repair only where one can run', () => {
    expect(getShipRows().map(x => [x.ship.id, x.station])).toEqual([
      ['worn', 'ANT'],
      ['elsewhere', 'BEN'],
      ['docked', 'ANT'],
      ['flying', undefined],
      // There is no warehouse at HUB.
      ['unhoused', undefined],
      ['intact', undefined],
    ]);
  });

  it('buys what the ANT warehouse lacks for all selected ships, then repairs each', async () => {
    seed({ LHP: 4, MFK: 24 });
    const { steps, fail } = await generate(['worn', 'docked']);
    expect(fail).toBe(false);
    expect(steps).toEqual([
      expect.objectContaining({ type: 'CXPO_BUY', exchange: 'AI1', ticker: 'LHP', amount: 6 }),
      { type: 'SHP_REPAIR', shipId: 'worn' },
      { type: 'SHP_REPAIR', shipId: 'docked' },
    ]);
  });

  it('leaves out ships that are not selected or no longer qualify', async () => {
    seed({ LHP: 5, MFK: 12 });
    const { steps } = await generate(['docked', 'intact', 'flying', 'unhoused']);
    expect(steps).toEqual([{ type: 'SHP_REPAIR', shipId: 'docked' }]);
  });

  it('finishes one exchange before the next, buying where each ship is docked', async () => {
    const { steps } = await generate(['elsewhere', 'docked']);
    expect(steps).toEqual([
      expect.objectContaining({ type: 'CXPO_BUY', exchange: 'AI1', ticker: 'LHP', amount: 5 }),
      expect.objectContaining({ type: 'CXPO_BUY', exchange: 'AI1', ticker: 'MFK', amount: 12 }),
      { type: 'SHP_REPAIR', shipId: 'docked' },
      expect.objectContaining({ type: 'CXPO_BUY', exchange: 'CI1', ticker: 'LHP', amount: 5 }),
      expect.objectContaining({ type: 'CXPO_BUY', exchange: 'CI1', ticker: 'MFK', amount: 12 }),
      { type: 'SHP_REPAIR', shipId: 'elsewhere' },
    ]);
  });

  it('repairs nothing until the player picks a ship', async () => {
    expect(await generate()).toEqual({ steps: [], fail: true });
  });

  it('opens SHP when one store there holds the whole repair', async () => {
    seed({ LHP: 5, MFK: 12 });
    const ctx = await execute('docked');
    expect(ctx.requestTile).toHaveBeenCalledWith('SHP AVI-docked');
    expect(ctx.skip).not.toHaveBeenCalled();
  });

  it('skips a ship whose materials are split between the warehouse and its cargo', async () => {
    seed({ LHP: 5 }, { MFK: 12 });
    const ctx = await execute('docked');
    expect(ctx.skip).toHaveBeenCalled();
    expect(ctx.requestTile).not.toHaveBeenCalled();
  });
});
