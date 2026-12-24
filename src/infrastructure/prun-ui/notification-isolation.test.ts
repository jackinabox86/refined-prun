import { describe, expect, it } from 'vitest';
import {
  asHandled,
  getOtherPending,
  isIsolated,
} from '@src/infrastructure/prun-ui/notification-isolation';

function alert(id: string, seen: boolean, read: boolean, contextId = 'company') {
  return { id, seen, read, contextId } as PrunApi.Alert;
}

describe('getOtherPending', () => {
  it('returns every pending notification of the context except the targets', () => {
    const alerts = [
      alert('target', false, false),
      alert('unseen', false, false),
      alert('unread', true, false),
      alert('read-unseen', false, true),
      alert('done', true, true),
      alert('gov', false, false, 'government'),
    ];
    const others = getOtherPending(alerts, 'company', new Set(['target']));
    expect(others.map(x => x.id)).toEqual(['unseen', 'unread', 'read-unseen']);
  });
});

describe('asHandled', () => {
  it('leaves the original untouched, since it is put back later', () => {
    const original = alert('a', false, false);
    expect(asHandled(original)).toMatchObject({ id: 'a', seen: true, read: true });
    expect(original).toMatchObject({ seen: false, read: false });
  });
});

describe('isIsolated', () => {
  const targets = new Set(['target']);

  it('accepts only when the targets alone are pending', () => {
    const target = { id: 'target', handled: false };
    expect(isIsolated([target, { id: 'other', handled: true }], targets)).toBe(true);
    expect(isIsolated([target, { id: 'other', handled: false }], targets)).toBe(false);
    expect(isIsolated([target, { id: null, handled: false }], targets)).toBe(false);
  });

  it('waits until the panel lists every target', () => {
    expect(isIsolated([], targets)).toBe(false);
    expect(isIsolated([{ id: 'other', handled: true }], targets)).toBe(false);
  });
});
