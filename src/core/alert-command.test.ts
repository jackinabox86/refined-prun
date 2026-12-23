import { describe, expect, it } from 'vitest';
import { getAlertCommand } from '@src/core/alert-command';
import { registerNotificationClickCommand } from '@src/infrastructure/prun-ui/notification-click-commands';

const system = { type: 'SYSTEM', entity: { id: 's', naturalId: 'UV-351', name: 'UV-351' } };
const planet = { type: 'PLANET', entity: { id: 'p', naturalId: 'UV-351a', name: 'Katoa' } };
const station = { type: 'STATION', entity: { id: 't', naturalId: 'ANT', name: 'Antares' } };
const gateway = { type: 'SATELLITE', entity: { id: 'g', naturalId: 'GTW-1', name: 'Gate' } };

function alert(type: PrunApi.AlertType, data: Record<string, unknown> = {}, naturalId = '') {
  return {
    type,
    naturalId,
    data: Object.entries(data).map(([key, value]) => ({ key, value })),
  } as PrunApi.Alert;
}

function at(...lines: unknown[]) {
  return { address: { lines } };
}

describe('getAlertCommand', () => {
  it('shortens ids the way the game does', () => {
    expect(getAlertCommand(alert('CONTRACT_CONTRACT_CLOSED', {}, '0123456789abcdef'))).toBe(
      'CONT 01234567',
    );
    expect(getAlertCommand(alert('SHIP_ROUTE_EXECUTION_COMPLETED', {}, 'AVI-123456'))).toBe(
      'SHP AVI-123456',
    );
  });

  it('opens an arrival by destination kind', () => {
    const arrival = (...lines: unknown[]) =>
      getAlertCommand(alert('SHIP_FLIGHT_ENDED', { destination: at(...lines) }));
    expect(arrival(system, planet)).toBe('PLI UV-351a');
    expect(arrival(system, station)).toBe('STNS ANT');
    expect(arrival(system, planet, gateway)).toBe('GTW GTW-1');
    expect(arrival(system)).toBe('MS UV-351');
  });

  it('opens nothing when the alert lacks the target', () => {
    expect(getAlertCommand(alert('RELEASE_NOTES'))).toBeUndefined();
    expect(getAlertCommand(alert('WAREHOUSE_STORE_UNLOCKED'))).toBeUndefined();
  });

  // Last, because a registered resolver stays for the rest of the file.
  it('prefers the replacement registered by a NOTS feature', () => {
    registerNotificationClickCommand(x =>
      x.type === 'SHIP_FLIGHT_ENDED' ? 'SHPI AVI-1' : undefined,
    );
    expect(getAlertCommand(alert('SHIP_FLIGHT_ENDED', { destination: at(system, planet) }))).toBe(
      'SHPI AVI-1',
    );
  });
});
