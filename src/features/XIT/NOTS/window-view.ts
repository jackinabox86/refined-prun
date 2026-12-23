interface WindowView {
  tabId: string;
  scrollTop: number;
}

// Opening the first companion splits the window, which remounts this panel in a
// new tile. The window element survives the split, so the view is kept on it.
const views = new WeakMap<Element, WindowView>();

export function getWindowView(windowEl: Element | null) {
  return windowEl === null ? undefined : views.get(windowEl);
}

export function setWindowView(windowEl: Element | null, view: WindowView) {
  if (windowEl !== null) {
    views.set(windowEl, view);
  }
}
