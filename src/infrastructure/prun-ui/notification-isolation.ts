// The game's "mark all" buttons act on every pending notification in its own
// state. To limit them to some, the others are first shown to the game as
// already handled, and put back right after the click.

export function getOtherPending(
  alerts: PrunApi.Alert[],
  contextId: string | undefined,
  targetIds: Set<string>,
) {
  return alerts.filter(
    x => x.contextId === contextId && !targetIds.has(x.id) && !(x.seen && x.read),
  );
}

export function asHandled(alert: PrunApi.Alert): PrunApi.Alert {
  return { ...alert, seen: true, read: true };
}

interface NotsRow {
  id: string | null;
  handled: boolean;
}

// Whether the game's panel lists every target, and nothing else is pending.
export function isIsolated(rows: NotsRow[], targetIds: Set<string>) {
  const ids = new Set(rows.map(x => x.id));
  return (
    [...targetIds].every(x => ids.has(x)) &&
    rows.every(x => x.handled || (x.id !== null && targetIds.has(x.id)))
  );
}
