import { explainRestock, type RestockMaterialLog } from '@src/features/XIT/ROUTE/restock-log';
import { originRows, originStoreStock } from '@src/features/XIT/ROUTE/route-origins';
import { userData } from '@src/store/user-data';

export interface RestockSnapshotOrigin {
  exchange: string;
  // The bill the restock window buys, before CX stock.
  materials: Record<string, number>;
  log: RestockMaterialLog[];
  // Saved routes from here that add nothing to the bill, and why.
  skipped: { id: string; name: string; reason: string }[];
}

export interface RestockSnapshot {
  time: number;
  // The Resupply days the bill covers.
  days: number;
  origins: RestockSnapshotOrigin[];
}

// The bill of one exchange, or of every exchange origin, and how it was reached.
// The restock window and XIT RESTOCKLOG both read it, so they cannot disagree.
export function takeRestockSnapshot(now: number, exchange?: string): RestockSnapshot {
  const origins = originRows(now)
    .filter(row => row.kind === 'cx' && (exchange === undefined || row.id === exchange))
    .map(row => {
      const counted = new Set(row.restockRuns.map(x => x.route.id));
      return {
        exchange: row.id,
        materials: row.restock,
        log: explainRestock(
          row.restock,
          row.restockRuns,
          originStoreStock({ kind: 'cx', id: row.id }),
        ),
        skipped: userData.routes
          .filter(x => x.stops[0]?.kind === 'cx' && x.stops[0].id === row.id && !counted.has(x.id))
          .map(x => ({
            id: x.id,
            name: x.name,
            reason:
              x.loop === false
                ? 'a one-way route buys its own load when it is assigned'
                : 'no departure inside the resupply days, or its load cannot be planned yet',
          })),
      };
    });
  return { time: now, days: userData.settings.routeSupply.days, origins };
}

// Snapshots the restock windows took, so a log opened from one explains that
// window's bill and not a newer one. Only the last few windows are kept.
const MAX_KEPT = 10;
const kept = new Map<string, RestockSnapshot>();

export function keepRestockSnapshot(snapshot: RestockSnapshot) {
  const id = String(snapshot.time);
  kept.set(id, snapshot);
  for (const key of kept.keys()) {
    if (kept.size <= MAX_KEPT) {
      break;
    }
    kept.delete(key);
  }
  return id;
}

export function keptRestockSnapshot(id: string | undefined) {
  return id === undefined ? undefined : kept.get(id);
}
