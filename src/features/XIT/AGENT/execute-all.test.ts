import { describe, expect, it } from 'vitest';
import { nextReadyMessageId, readyMessageIds } from '@src/features/XIT/AGENT/execute-all';

const entry = (messageId: string, ready = true) => ({ messageId, ready });

describe('XIT AGENT execute all queue', () => {
  it('takes only the open acts, in list order', () => {
    expect(readyMessageIds([entry('a'), entry('b', false), entry('c')])).toEqual(['a', 'c']);
  });

  it('moves on when the finished act has left the list', () => {
    expect(nextReadyMessageId(['a', 'b', 'c'], 'a', [entry('b'), entry('c')])).toBe('b');
  });

  it('does not repeat a finished act that is still listed', () => {
    expect(nextReadyMessageId(['a', 'b'], 'b', [entry('a'), entry('b')])).toBeUndefined();
  });

  it('passes over acts that were dismissed or whose ship left', () => {
    expect(nextReadyMessageId(['a', 'b', 'c', 'd'], 'a', [entry('c', false), entry('d')])).toBe(
      'd',
    );
  });

  it('ignores acts that became ready after the run started', () => {
    expect(nextReadyMessageId(['a'], 'a', [entry('new')])).toBeUndefined();
  });
});
