interface WindowView {
  tabId: string;
  // The notification clicked last.
  alertId?: string;
}

// Opening the first companion splits the window, which remounts this panel in a
// new, narrower tile. The window element survives the split, so the view is kept
// on it. A scroll offset would land on another row once the text wraps.
const views = new WeakMap<Element, WindowView>();

export function getWindowView(windowEl: Element | null) {
  return windowEl === null ? undefined : views.get(windowEl);
}

export function setWindowView(windowEl: Element | null, view: WindowView) {
  if (windowEl !== null) {
    views.set(windowEl, view);
  }
}
