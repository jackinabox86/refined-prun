import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { getPrunId } from '@src/infrastructure/prun-ui/attributes';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { closePrunWindow } from '@src/infrastructure/prun-ui/utils/close-prun-window';
import { topmostWindow, windowStackIndex } from '@src/infrastructure/prun-ui/utils/window-stack';
import {
  hideWindow,
  isWindowHidden,
  unhideWindow,
} from '@src/infrastructure/prun-ui/utils/window-visibility';
import { clickElement } from '@src/util';
import { onNodeTreeMutation } from '@src/utils/on-node-tree-mutation';
import { sleep } from '@src/utils/sleep';

const ROW_WAIT_MS = 5000;
const POLL_MS = 50;
const SETTLE_MS = 400;

let last: Promise<void> | undefined;

// Marks one notification read by clicking the game's own row for it in a NOTS
// buffer. That click writes to the server, so call this only from a player's
// click on the same notification. Calls run one at a time.
export function markNotificationRead(alertId: string) {
  last = clickAfter(last, alertId);
  return last;
}

async function clickAfter(previous: Promise<void> | undefined, alertId: string) {
  await previous;
  try {
    await clickNotificationRow(alertId);
  } catch (e) {
    console.error(e);
  }
}

async function clickNotificationRow(alertId: string) {
  const alert = alertsStore.getById(alertId);
  if (alert === undefined || alert.read) {
    return;
  }
  const prior = topmostWindow(_$$(document, C.Window.window).filter(x => !isWindowHidden(x)));
  const nots = tiles.find('NOTS', true)[0]?.anchor ?? (await openHiddenNots());
  const row = await waitForRow(nots, alertId);
  if (row !== undefined) {
    await clickRowWithoutTarget(row);
  }
  if (prior?.isConnected && topmostWindow(_$$(document, C.Window.window)) !== prior) {
    void clickElement(_$(prior, C.Window.header) as HTMLElement | undefined);
  }
}

// Stays open for the next notification: closing a NOTS buffer makes the game
// mark every notification seen.
async function openHiddenNots() {
  const windowEl = (await showBuffer('NOTS', {
    force: true,
    autoClose: true,
    closeWhen: ref(false),
  })) as HTMLElement;
  revealOnRequest(windowEl);
  return windowEl;
}

// The game reuses an open buffer, so a player who asks for NOTS gets this one.
// It raises the buffer, unless the buffer is already on top because every other
// window was closed. The header button is caught separately for that case.
function revealOnRequest(windowEl: HTMLElement) {
  const openedAt = windowStackIndex(windowEl);
  const reveal = () => {
    observer.disconnect();
    document.removeEventListener('click', onClick, true);
    unhideWindow(windowEl);
  };
  const observer = new MutationObserver(() => {
    if (windowStackIndex(windowEl) > openedAt) {
      reveal();
    }
  });
  const onClick = (ev: MouseEvent) => {
    if (isNotsButtonClick(ev)) {
      reveal();
    }
  };
  observer.observe(windowEl, { attributeFilter: ['style'] });
  document.addEventListener('click', onClick, true);
}

// The NOTS button in the game's header.
export function isNotsButtonClick(ev: MouseEvent) {
  return (
    ev.target instanceof Element && ev.target.closest(`.${C.AlertsHeadItem.container}`) !== null
  );
}

async function waitForRow(nots: Element, alertId: string) {
  for (let elapsed = 0; elapsed < ROW_WAIT_MS; elapsed += POLL_MS) {
    const row = _$$(nots, C.AlertListItem.container).find(x => getPrunId(x) === alertId);
    if (row !== undefined) {
      return row;
    }
    await sleep(POLL_MS);
  }
  return undefined;
}

// The game's click also opens the notification's target. The player already has
// it, so a window that this click opens is hidden before it paints, then closed.
async function clickRowWithoutTarget(row: HTMLElement) {
  const windows = document.getElementsByClassName(C.Window.window);
  const before = new Set(Array.from(windows));
  // A window with a command input comes from New BFR, not from the row.
  const findTarget = () =>
    Array.from(windows).find(x => !before.has(x) && !_$(x, C.PanelSelector.input));

  const target = await new Promise<Element | undefined>(resolve => {
    const stopWatching = onNodeTreeMutation(document, () => {
      const windowEl = findTarget();
      if (windowEl === undefined) {
        return false;
      }
      hideWindow(windowEl);
      resolve(windowEl);
      return true;
    });
    setTimeout(() => {
      stopWatching();
      resolve(undefined);
    }, SETTLE_MS);
    // The NOTS features act on a plain, Shift or Ctrl click. With both keys
    // held, only the game handles the click.
    row.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, shiftKey: true }),
    );
  });
  if (target === undefined) {
    return;
  }
  await sleep(0);
  try {
    closePrunWindow(target);
  } catch (e) {
    unhideWindow(target);
    throw e;
  }
}
