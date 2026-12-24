import { describe, expect, it, vi } from 'vitest';
import { releasedChangelog, splitCodeSpans } from './changelog-data';

vi.mock('@src/infrastructure/shell/config', () => ({ default: {} }));

describe('splitCodeSpans', () => {
  it('separates code spans from plain text', () => {
    expect(splitCodeSpans('`XIT ACT` / `XIT AGENT`: Set it to `ANT`.')).toEqual([
      { text: 'XIT ACT', code: true },
      { text: ' / ', code: false },
      { text: 'XIT AGENT', code: true },
      { text: ': Set it to ', code: false },
      { text: 'ANT', code: true },
      { text: '.', code: false },
    ]);
  });

  it('keeps an unpaired backtick as text', () => {
    expect(splitCodeSpans('a ` b')).toEqual([{ text: 'a ` b', code: false }]);
  });

  it('changes nothing but the backticks in every shipped entry', () => {
    const items = releasedChangelog.flatMap(x => x.sections).flatMap(x => x.items);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      const text = splitCodeSpans(item)
        .map(x => x.text)
        .join('');
      expect(text).toBe(item.replaceAll('`', ''));
    }
  });
});
