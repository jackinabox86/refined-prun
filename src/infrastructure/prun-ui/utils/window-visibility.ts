import { getPrunId } from '@src/infrastructure/prun-ui/attributes';
import css from '@src/utils/css-utils.module.css';

// Both also cover the window's tab in the dock.
export function hideWindow(windowEl: Element) {
  windowEl.classList.add(css.hidden);
  findDockTab(windowEl)?.classList.add(css.hidden);
}

export function unhideWindow(windowEl: Element) {
  windowEl.classList.remove(css.hidden);
  findDockTab(windowEl)?.classList.remove(css.hidden);
}

export function isWindowHidden(windowEl: Element) {
  return windowEl.classList.contains(css.hidden);
}

function findDockTab(windowEl: Element) {
  const tile = _$(windowEl, C.Tile.tile);
  const dockLabel = tile ? getPrunId(tile)?.padStart(2, '0') : undefined;
  if (dockLabel === undefined) {
    return undefined;
  }
  return _$$(document, C.Dock.buffer).find(x => _$(x, C.Dock.title)?.textContent === dockLabel);
}
