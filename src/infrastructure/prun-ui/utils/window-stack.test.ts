import { describe, expect, it } from 'vitest';
import { topmostWindow, windowStackIndex } from './window-stack';

describe('window stacking', () => {
  // Live C.Window.window nodes set inline z-index (2026-09-07): unfocused 1000/1001, focused 1002.
  it('reads the inline z-index PrUn sets on floating windows', () => {
    expect(windowStackIndex({ style: { zIndex: '1000' } })).toBe(1000);
    expect(windowStackIndex({ style: { zIndex: '1002' } })).toBe(1002);
    expect(windowStackIndex({})).toBe(0);
  });

  it('picks the highest z-index window, not document order', () => {
    const back = { style: { zIndex: '1002' } };
    const front = { style: { zIndex: '1001' } };
    // Live 2026-09-07: first in document order held the lower z-index.
    expect(topmostWindow([front, back])).toBe(back);
    expect(topmostWindow([back, front])).toBe(back);
  });

  it('on a z-index tie, picks the last window in document order', () => {
    const first = { style: { zIndex: '1001' } };
    const last = { style: { zIndex: '1001' } };
    expect(topmostWindow([first, last])).toBe(last);
  });
});
