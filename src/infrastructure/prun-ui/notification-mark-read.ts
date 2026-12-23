import { ALERTS_ALERTS } from '@src/infrastructure/prun-api/client-messages';
import { activeContextId } from '@src/infrastructure/prun-api/data/active-context';
import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { dispatchClientPrunMessage } from '@src/infrastructure/prun-api/prun-api-listener';
import { getPrunId } from '@src/infrastructure/prun-ui/attributes';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import {
  asHandled,
  getOtherPending,
  isIsolated,
} from '@src/infrastructure/prun-ui/notification-isolation';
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
  return enqueue(async () => {
    if (getPending([alertId], 'read').size === 0) {
      return;
    }
    await useNots(async nots => {
      const row = await waitForRow(nots, alertId);
      if (row !== undefined) {
        await clickRowWithoutTarget(row);
      }
    });
  });
}

// Mark several notifications of the active context with the game's own "mark
// all" buttons. These write to the server too, so the same rule applies.
export function markNotificationsRead(alerts: PrunApi.Alert[]) {
  return markMany(alerts, 'read', () => L.NotificationsPanel.link.markAllAsRead());
}

export function markNotificationsSeen(alerts: PrunApi.Alert[]) {
  return markMany(alerts, 'seen', () => L.NotificationsPanel.link.markAllAsSeen());
}

async function markMany(
  alerts: PrunApi.Alert[],
  flag: 'read' | 'seen',
  getLabel: () => string | undefined,
) {
  const ids = alerts.filter(x => !x[flag]).map(x => x.id);
  if (ids.length === 0) {
    return;
  }
  await enqueue(async () => {
    const targetIds = getPending(ids, flag);
    if (targetIds.size > 0) {
      await useNots(nots => clickMarkAll(nots, targetIds, getLabel()));
    }
  });
}

function getPending(ids: string[], flag: 'read' | 'seen') {
  return new Set(ids.filter(x => alertsStore.getById(x)?.[flag] === false));
}

function enqueue(action: () => Promise<void>) {
  last = runAfter(last, action);
  return last;
}

async function runAfter(previous: Promise<void> | undefined, action: () => Promise<void>) {
  await previous;
  try {
    await action();
  } catch (e) {
    console.error(e);
  }
}

// The button marks everything pending in the game's state, so it is clicked only
// once the panel shows that nothing but the targets is pending.
async function clickMarkAll(nots: Element, targetIds: Set<string>, label: string | undefined) {
  const maskedIds = new Set<string>();
  try {
    for (let elapsed = 0; elapsed < ROW_WAIT_MS; elapsed += POLL_MS) {
      // Every time, because a new notification can arrive in between.
      const others = getOtherPending(
        alertsStore.all.value ?? [],
        activeContextId.value,
        targetIds,
      ).filter(x => !maskedIds.has(x.id));
      if (others.length > 0) {
        if (!dispatchClientPrunMessage(ALERTS_ALERTS(others.map(asHandled)))) {
          return;
        }
        for (const alert of others) {
          maskedIds.add(alert.id);
        }
      }
      // Also gives the game time to take in the messages above.
      await sleep(POLL_MS);
      const button = _$$(nots, C.Button.btn).find(x => x.textContent === label);
      if (button !== undefined && isIsolated(getRows(nots), targetIds)) {
        button.click();
        return;
      }
    }
    console.error('NOTS did not show the notifications to mark');
  } finally {
    // From the store again, which kept up with the server in the meantime.
    const masked = [...maskedIds].map(x => alertsStore.getById(x)).filter(x => x !== undefined);
    if (masked.length > 0) {
      dispatchClientPrunMessage(ALERTS_ALERTS(masked));
    }
  }
}

function getRows(nots: Element) {
  return _$$(nots, C.AlertListItem.container).map(x => ({
    id: getPrunId(x),
    handled: _$(x, C.AlertListItem.indicatorRead) !== undefined,
  }));
}

async function useNots(action: (nots: Element) => Promise<void>) {
  const prior = topmostWindow(_$$(document, C.Window.window).filter(x => !isWindowHidden(x)));
  const nots = tiles.find('NOTS', true)[0]?.anchor ?? (await openHiddenNots());
  await action(nots);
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
