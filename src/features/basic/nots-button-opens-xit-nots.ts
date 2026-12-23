import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { isNotsButtonClick } from '@src/infrastructure/prun-ui/notification-mark-read';
import { clickElement } from '@src/util';

async function onClick(ev: MouseEvent) {
  if (!isNotsButtonClick(ev)) {
    return;
  }
  ev.preventDefault();
  ev.stopImmediatePropagation();
  await openXitNots();
  // The button also marks every notification seen, which resets its counter.
  // Closing a NOTS buffer does the same.
  if (alertsStore.all.value?.some(x => !x.seen)) {
    await showBuffer('NOTS', { force: true, autoClose: true });
  }
}

async function openXitNots() {
  // A companion splits the window, and showBuffer cannot focus a split one.
  const open = tiles.find('XIT NOTS', true).find(x => x.window !== null);
  if (open?.window) {
    await clickElement(_$(open.window, C.Window.header) as HTMLElement | undefined);
    return;
  }
  await showBuffer('XIT NOTS');
}

function init() {
  // On window, to run before the game and before the listeners on document.
  window.addEventListener('click', ev => void onClick(ev), true);
}

features.add(
  import.meta.url,
  init,
  'NOTS: The header button opens XIT NOTS instead. Off by default.',
);
