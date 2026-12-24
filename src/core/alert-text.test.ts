import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from '@formatjs/icu-messageformat-parser';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { getAlertText, getAlertTextParts } from '@src/core/alert-text';
import { loadPrunI18N } from '@src/infrastructure/prun-ui/i18n';

const templates: Record<string, string> = {
  'Alert.PRODUCTION_ORDER_FINISHED':
    '{quantity, plural, one {One unit} other {{quantity} units}} of {material} at {address}.',
  'Alert.CONTRACT_CONDITION_FULFILLED': '{partner} fulfilled {contract}: {conditionType}.',
  'Alert.SHIP_FLIGHT_ENDED': '{registration} arrived at {destination}.',
  'Alert.SHIP_ROUTE_EXECUTION_COMPLETED': '{ship} completed {route}.',
  'Alert.POPULATION_PROJECT_UPGRADED': '{type} at {address} is level {level}.',
  'Alert.COMEX_ORDER_FILLED': 'Filled at {exchangeName}.',
  'Alert.GATEWAY_LINK_ESTABLISHED': '{gateway} to {otherGateway}.',
  'Alert.RELEASE_NOTES': 'New release.',
  'Alert.USER_STEAM_REVIEW': '{missing}',
  'ConditionType.CONDITION_PAYMENT': 'payment',
  'Reactor.safetyStation_name': 'Safety Station',
  'Material.rations.name': 'Basic Rations',
};

const planet = {
  address: {
    lines: [
      { type: 'SYSTEM', entity: { id: 's', naturalId: 'UV-351', name: 'UV-351' } },
      { type: 'PLANET', entity: { id: 'p', naturalId: 'UV-351a', name: 'Katoa' } },
    ],
  },
};

function text(type: PrunApi.AlertType, data: Record<string, unknown> = {}, naturalId = 'n') {
  return getAlertText({
    type,
    naturalId,
    data: Object.entries(data).map(([key, value]) => ({ key, value })),
  } as PrunApi.Alert);
}

describe('getAlertText', () => {
  beforeEach(() => {
    dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
    dispatch({
      type: 'WORLD_MATERIAL_CATEGORIES',
      data: { categories: [{ materials: [{ id: 'm', name: 'rations', ticker: 'RAT' }] }] },
    });
    vi.stubGlobal('window', {
      PrUn_i18n: Object.fromEntries(Object.entries(templates).map(([k, v]) => [k, parse(v)])),
    });
    loadPrunI18N();
  });

  it('fills plurals, tickers and planet names', () => {
    const data = { material: 'rations', address: planet };
    expect(text('PRODUCTION_ORDER_FINISHED', { ...data, quantity: 1 })).toBe(
      'One unit of RAT at Katoa.',
    );
    expect(text('PRODUCTION_ORDER_FINISHED', { ...data, quantity: 20 })).toBe(
      '20 units of RAT at Katoa.',
    );
  });

  it('marks planets, stations and gateways, but not the same word elsewhere', () => {
    const places = (type: PrunApi.AlertType, data: Record<string, unknown>) =>
      getAlertTextParts({
        type,
        naturalId: 'n',
        data: Object.entries(data).map(([key, value]) => ({ key, value })),
      } as PrunApi.Alert).map(x => (x.isPlace ? `[${x.text}]` : x.text));
    const station = { type: 'STATION', entity: { id: 'x', name: 'Antares Station' } };

    expect(places('SHIP_FLIGHT_ENDED', { registration: 'Katoa', destination: planet })).toEqual([
      'Katoa arrived at ',
      '[Katoa]',
      '.',
    ]);
    expect(
      places('SHIP_FLIGHT_ENDED', { destination: { address: { lines: [station] } } }),
    ).toContain('[Antares Station]');
    expect(
      places('COMEX_ORDER_FILLED', { exchange: { name: 'Antares Station Commodity Exchange' } }),
    ).toEqual(['Filled at ', '[Antares Station]', ' Commodity Exchange.']);
    expect(
      places('GATEWAY_LINK_ESTABLISHED', { gateway: { name: 'North' }, otherGateway: {} }),
    ).toEqual(['[North]', ' to --.']);
  });

  it('resolves contract, ship and building names from the stores', () => {
    dispatch({
      type: 'CONTRACTS_CONTRACTS',
      data: {
        contracts: [{ id: 'c', localId: 'ABC123', conditions: [{ id: 'x', type: 'PAYMENT' }] }],
      },
    });
    dispatch({
      type: 'SHIP_SHIPS',
      data: { ships: [{ id: 'ship', registration: 'AVI-1', name: 'Hauler' }] },
    });
    expect(
      text('CONTRACT_CONDITION_FULFILLED', { partner: { name: 'Acme' }, condition: 'x' }, 'ABC123'),
    ).toBe('Acme fulfilled ABC123: payment.');
    expect(text('SHIP_FLIGHT_ENDED', { shipId: 'ship', destination: planet })).toBe(
      'Hauler arrived at Katoa.',
    );
    expect(
      text('POPULATION_PROJECT_UPGRADED', { type: 'safetyStation', address: planet, level: 2 }),
    ).toBe('Safety Station at Katoa is level 2.');
  });

  it('names a government partner, which has no name', () => {
    const partner = { id: 'gov', currency: { code: 'ICA' } };
    expect(text('CONTRACT_CONDITION_FULFILLED', { partner }, 'ABC123')).toBe(
      'Planetary Government fulfilled ABC123: --.',
    );
  });

  it('uses a placeholder for what it cannot resolve', () => {
    expect(text('SHIP_ROUTE_EXECUTION_COMPLETED', { shipId: 'gone', routeId: 'r' })).toBe(
      '-- completed --.',
    );
    expect(text('RELEASE_NOTES')).toBe('New release.');
  });

  it('falls back to the type when a template fails', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(text('USER_STEAM_REVIEW')).toBe('User steam review');
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('names a type the game has no sentence for, even without data', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const alert = { id: 'a', type: 'BRAND_NEW_THING', naturalId: 'n' } as unknown as PrunApi.Alert;
    expect(getAlertText(alert)).toBe('Brand new thing');
    error.mockRestore();
  });
});
