// Delay and source of the timer callback that blinks a light on the game's loading screen.
// Each light restarts its own timer with a delay of 250 to 400 ms.
const minDelay = 250;
const maxDelay = 400;
const blinkSource = /150\s*\*\s*Math\.random\(\)\s*\+\s*250/;

// The lights on the loading screen never cancel their timers when the screen closes. Every
// tick then queues a React state update on an unmounted component, and React keeps them all.
// This ends each loop at its first restart after the screen closes. It stays installed
// instead of running for a few seconds, because browsers can delay timers in a hidden tab
// by a minute. If a game update changes the callback, nothing matches and nothing is dropped.
export function stopLoadingLightTimers(target: Window, isLoadingScreenOpen: () => boolean) {
  const setTimeout = target.setTimeout;
  target.setTimeout = function (handler: TimerHandler, timeout?: number, ...args: unknown[]) {
    // The delay check comes first to keep all other timers cheap.
    if (isBlinkDelay(timeout) && isBlinkCallback(handler) && !isLoadingScreenOpen()) {
      return 0;
    }
    return setTimeout.call(target, handler, timeout, ...args);
  } as typeof target.setTimeout;
}

function isBlinkDelay(timeout: number | undefined) {
  return timeout !== undefined && timeout >= minDelay && timeout <= maxDelay;
}

function isBlinkCallback(handler: TimerHandler) {
  return (
    typeof handler === 'function' && blinkSource.test(Function.prototype.toString.call(handler))
  );
}
