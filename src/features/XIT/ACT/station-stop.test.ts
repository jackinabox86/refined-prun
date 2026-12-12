import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { channelIdentifier } from '@src/infrastructure/prun-api/data/agent-channel';
import { deserializeStorage, stopName } from '@src/features/XIT/ACT/actions/utils';
import { agentReadyPackages, compactActionPackageForSync } from '@src/features/XIT/ACT/agent-sync';

vi.mock('@src/infrastructure/prun-ui/buffers', () => ({ showBuffer: vi.fn() }));

const channelId = 'refined-agent-channel';

function address(type: string, naturalId: string, name: string) {
  return { lines: [{ type, entity: { id: naturalId, naturalId, name } }] };
}

const station = address('STATION', 'ANT', 'Antares Station');
const base = address('PLANET', 'ZV-307c', 'Promitor');

function dockShip(location: typeof station) {
  dispatch({
    type: 'SHIP_SHIPS',
    data: {
      ships: [
        { id: 'ship', idShipStore: 'cargo', name: 'Hauler', flightId: null, address: location },
      ],
    },
  });
}

function offload(id: string, stop: string) {
  const { p } = compactActionPackageForSync({
    global: { name: 'Auto Offload' },
    groups: [{ type: 'Manual', name: 'Auto Offload', materials: { RAT: 1 } }],
    actions: [
      {
        type: 'MTRA',
        name: 'Auto Offload',
        group: 'Auto Offload',
        origin: 'Hauler Cargo',
        dest: stopName(stop),
      },
    ],
  });
  return chat(JSON.stringify({ k: 'ap', v: 1, i: id, p }), Date.now() - 1000);
}

function chat(message: string, timestamp: number) {
  return { messageId: message, type: 'CHAT', message, time: { timestamp }, channelId };
}

function postMessages(messages: ReturnType<typeof chat>[]) {
  dispatch({
    type: 'CHANNEL_CLIENT_MEMBERSHIP',
    data: { type: 'GROUP', identifier: channelIdentifier, channelId, joined: true },
  });
  dispatch({ type: 'CHANNEL_MESSAGE_LIST', data: { channelId, messages, hasMore: false } });
}

describe('station warehouse stop', () => {
  beforeEach(() => {
    dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
    dispatch({ type: 'SITE_SITES', data: { sites: [{ siteId: 'site', address: base }] } });
    dispatch({
      type: 'WAREHOUSE_STORAGES',
      data: {
        storages: [
          { warehouseId: 'station-warehouse', address: station },
          { warehouseId: 'base-warehouse', address: base },
        ],
      },
    });
    dispatch({
      type: 'STORAGE_STORAGES',
      data: {
        stores: [
          { id: 'cargo', addressableId: 'ship', type: 'SHIP_STORE', items: [] },
          { id: 'base-store', addressableId: 'site', type: 'STORE', items: [] },
          { id: 'station-store', addressableId: 'station-warehouse', type: 'WAREHOUSE_STORE' },
          { id: 'planet-store', addressableId: 'base-warehouse', type: 'WAREHOUSE_STORE' },
        ],
      },
    });
    dockShip(station);
  });

  it('names the warehouse only where the player has no base', () => {
    expect(stopName('ANT')).toBe('Antares Station Warehouse');
    expect(deserializeStorage(stopName('ANT'))?.id).toBe('station-store');
    expect(stopName('ZV-307c')).toBe('Promitor Base');
    expect(stopName('XX-000a')).toBe('XX-000a Base');
  });

  it('resolves a posted station stop and waits until the ship docks there', () => {
    dockShip(base);
    postMessages([offload('b11', 'ANT')]);
    expect(agentReadyPackages.value[0]).toMatchObject({
      ready: false,
      destination: { naturalId: 'ANT', name: 'Antares Station', station: true },
    });

    dockShip(station);
    expect(agentReadyPackages.value[0]!.ready).toBe(true);
  });

  it('holds the last stop of a round trip until the earlier stop is done', () => {
    const stops = [offload('b11-1', 'ZV-307c'), offload('b11-2', 'ANT')];
    postMessages(stops);
    const last = () => agentReadyPackages.value.find(x => x.id === 'b11-2');
    expect(last()).toMatchObject({ ready: false, waitingFor: 'b11-1' });

    postMessages([...stops, chat('b11-1', Date.now())]);
    expect(last()!.ready).toBe(true);
    expect(last()!.waitingFor).toBeUndefined();
  });
});
