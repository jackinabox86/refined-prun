import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import {
  alertsByCategory,
  getNewAlertCount,
  markCategoryViewed,
} from '@src/features/XIT/NOTS/visible-alerts';
import { userData } from '@src/store/user-data';

// The real module reads `location` at import time.
vi.mock('@src/infrastructure/prun-api/data/screens', () => ({ context: { value: undefined } }));

function alert(id: string, type: PrunApi.AlertType, timestamp: number, contextId = 'company') {
  return { id, type, contextId, time: { timestamp } };
}

describe('alertsByCategory', () => {
  beforeEach(() => {
    userData.notsViewed = {};
    dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
    dispatch({ type: 'USER_DATA', data: { contexts: [{ id: 'company', type: 'COMPANY' }] } });
  });

  it('is undefined until the alerts arrive', () => {
    expect(alertsByCategory.value).toBeUndefined();
  });

  it('splits by tab, newest first, for the active context only', () => {
    dispatch({
      type: 'ALERTS_ALERTS',
      data: {
        alerts: [
          alert('old', 'SHIP_FLIGHT_ENDED', 1),
          alert('new', 'SHIP_FLIGHT_ENDED', 2),
          alert('trade', 'COMEX_TRADE', 3),
          alert('gov', 'SHIP_FLIGHT_ENDED', 4, 'government'),
        ],
      },
    });
    expect(alertsByCategory.value!.FLEET.map(x => x.id)).toEqual(['new', 'old']);
    expect(alertsByCategory.value!.MARKET.map(x => x.id)).toEqual(['trade']);
    expect(alertsByCategory.value!.WORLD).toEqual([]);
  });

  it('leaves out types turned off in the game settings', () => {
    dispatch({ type: 'ALERTS_ALERTS', data: { alerts: [alert('trade', 'COMEX_TRADE', 1)] } });
    expect(alertsByCategory.value!.MARKET).toHaveLength(1);
    dispatch({
      type: 'NOTIFICATIONS_CONFIG',
      data: { inGameAlertSettings: [{ alertType: 'COMEX_TRADE', isEnabled: false }] },
    });
    expect(alertsByCategory.value!.MARKET).toHaveLength(0);
  });

  it('counts unread notifications as new until their tab was viewed', () => {
    dispatch({
      type: 'ALERTS_ALERTS',
      data: {
        alerts: [
          // Seen in the game, which must not clear the count here.
          { ...alert('a', 'COMEX_TRADE', 1), seen: true, read: false },
          { ...alert('b', 'COMEX_TRADE', 2), seen: false, read: false },
          { ...alert('c', 'COMEX_TRADE', 3), seen: true, read: true },
          alert('ship', 'SHIP_FLIGHT_ENDED', 1),
        ],
      },
    });
    expect(getNewAlertCount('MARKET')).toBe(2);

    markCategoryViewed('MARKET');
    expect(getNewAlertCount('MARKET')).toBe(0);
    expect(getNewAlertCount('FLEET')).toBe(1);

    dispatch({ type: 'ALERTS_ALERT', data: alert('d', 'COMEX_TRADE', 4) });
    expect(getNewAlertCount('MARKET')).toBe(1);
  });
});
