import { describe, expect, it, vi } from 'vitest';
import { stopLoadingLightTimers } from './loading-light-timers';

function setup() {
  const native = vi.fn<(...args: unknown[]) => number>(() => 42);
  const target = { setTimeout: native } as unknown as Window;
  const screen = { open: true };
  stopLoadingLightTimers(target, () => screen.open);
  return { native, target, screen };
}

// Same shape as the callback in the game bundle.
function createLight(target: Window) {
  return function blink() {
    target.setTimeout(blink, 150 * Math.random() + 250);
  };
}

describe('stopLoadingLightTimers', () => {
  it('lets the lights blink while the loading screen is open', () => {
    const { native, target } = setup();
    const blink = createLight(target);
    blink();
    expect(native).toHaveBeenCalledTimes(1);
    expect(native.mock.calls[0][0]).toBe(blink);
  });

  it('ends the loop once the loading screen has closed', () => {
    const { native, target, screen } = setup();
    screen.open = false;
    createLight(target)();
    expect(native).not.toHaveBeenCalled();
  });

  it('lets the lights blink again if the loading screen returns', () => {
    const { native, target, screen } = setup();
    screen.open = false;
    createLight(target)();
    screen.open = true;
    createLight(target)();
    expect(native).toHaveBeenCalledTimes(1);
  });

  it('passes other timers through unchanged', () => {
    const { native, target, screen } = setup();
    screen.open = false;
    const other = () => undefined;
    expect(target.setTimeout(other, 300, 'a', 'b')).toBe(42);
    expect(target.setTimeout(other)).toBe(42);
    expect(target.setTimeout('code', 300)).toBe(42);
    expect(native.mock.calls).toEqual([
      [other, 300, 'a', 'b'],
      [other, undefined],
      ['code', 300],
    ]);
  });
});
