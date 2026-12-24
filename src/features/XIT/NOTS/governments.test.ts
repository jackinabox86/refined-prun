import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { governments } from '@src/features/XIT/NOTS/governments';

// The real module reads the page at import time.
vi.mock('@src/infrastructure/prun-ui/context-names', () => ({
  contextNames: new Map(
    ['company', 'gov-c', 'gov-d', 'gov-b', 'gov-a', 'former-government'].map(x => [
      x,
      `Name of ${x}`,
    ]),
  ),
}));

function alert(id: string, contextId: string, seen = false) {
  return { id, contextId, seen };
}

describe('governments', () => {
  beforeEach(() => {
    dispatch({ type: 'CLIENT_CONNECTION_OPENED' });
    dispatch({
      type: 'USER_DATA',
      data: {
        contexts: [
          { id: 'company', type: 'COMPANY' },
          { id: 'gov-a', type: 'GOVERNMENT' },
          { id: 'gov-b', type: 'GOVERNMENT' },
          { id: 'gov-c', type: 'GOVERNMENT' },
          { id: 'gov-d', type: 'GOVERNMENT' },
        ],
      },
    });
  });

  it('puts governments with unseen notifications first and sorts each group by name', () => {
    dispatch({
      type: 'ALERTS_ALERTS',
      data: {
        alerts: [
          alert('1', 'company'),
          alert('2', 'gov-a', true),
          alert('3', 'gov-b'),
          alert('4', 'gov-d'),
          alert('5', 'gov-d'),
        ],
      },
    });
    expect(governments.value).toEqual([
      { id: 'gov-b', name: 'Name of gov-b', unseenCount: 1 },
      { id: 'gov-d', name: 'Name of gov-d', unseenCount: 2 },
      { id: 'gov-a', name: 'Name of gov-a', unseenCount: 0 },
      { id: 'gov-c', name: 'Name of gov-c', unseenCount: 0 },
    ]);
  });
});
