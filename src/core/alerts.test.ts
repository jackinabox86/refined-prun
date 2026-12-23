import { beforeEach, describe, expect, it } from 'vitest';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { unseenGovernmentAlertCounts } from '@src/core/alerts';

function alert(id: string, contextId: string, seen = false) {
  return { id, contextId, seen };
}

function counts() {
  return Object.fromEntries(unseenGovernmentAlertCounts.value);
}

describe('unseenGovernmentAlertCounts', () => {
  beforeEach(() => {
    dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
    dispatch({
      type: 'USER_DATA',
      data: {
        contexts: [
          { id: 'company', type: 'COMPANY' },
          { id: 'gov-a', type: 'GOVERNMENT' },
          { id: 'gov-b', type: 'GOVERNMENT' },
        ],
      },
    });
  });

  it('counts unseen alerts per government only', () => {
    dispatch({
      type: 'ALERTS_ALERTS',
      data: {
        alerts: [
          alert('1', 'gov-a'),
          alert('2', 'gov-a'),
          alert('3', 'gov-a', true),
          alert('4', 'gov-b', true),
          alert('5', 'company'),
          alert('6', 'former-government'),
        ],
      },
    });
    expect(counts()).toEqual({ 'gov-a': 2, 'gov-b': 0 });
  });

  it('follows new, seen and deleted alerts', () => {
    dispatch({ type: 'ALERTS_ALERTS', data: { alerts: [alert('1', 'gov-a')] } });
    dispatch({ type: 'ALERTS_ALERT', data: alert('2', 'gov-b') });
    expect(counts()).toEqual({ 'gov-a': 1, 'gov-b': 1 });
    dispatch({ type: 'ALERTS_ALERT', data: alert('1', 'gov-a', true) });
    dispatch({ type: 'ALERTS_ALERTS_DELETED', data: { alertIds: ['2'] } });
    expect(counts()).toEqual({ 'gov-a': 0, 'gov-b': 0 });
  });
});
