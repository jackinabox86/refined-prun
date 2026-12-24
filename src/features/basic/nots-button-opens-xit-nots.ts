import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { isNotsButtonClick } from '@src/infrastructure/prun-ui/notification-mark-read';
import { clickElement } from '@src/util';

function onClick(ev: MouseEvent) {
  if (!isNotsButtonClick(ev)) {
    return;
  }
  ev.preventDefault();
  ev.stopImmediatePropagation();
  void openXitNots();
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
  window.addEventListener('click', onClick, true);
}

features.add(
  import.meta.url,
  init,
  'NOTS: The header button opens XIT NOTS instead. Off by default.',
);
