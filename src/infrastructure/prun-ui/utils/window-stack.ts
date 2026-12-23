export function windowStackIndex(windowEl: unknown) {
  if (typeof windowEl !== 'object' || windowEl === null || !('style' in windowEl)) {
    return 0;
  }
  const z = Number.parseInt((windowEl as { style?: { zIndex?: string } }).style?.zIndex ?? '', 10);
  return Number.isNaN(z) ? 0 : z;
}

export function topmostWindow<T>(windows: ArrayLike<T>) {
  let top: T | undefined;
  let topZ = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < windows.length; i++) {
    const candidate = windows[i];
    const z = windowStackIndex(candidate);
    // Last in document order wins a z-index tie.
    if (top === undefined || z >= topZ) {
      top = candidate;
      topZ = z;
    }
  }
  return top;
}
