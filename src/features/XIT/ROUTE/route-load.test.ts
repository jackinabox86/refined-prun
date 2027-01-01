import { describe, expect, it, vi } from 'vitest';
import type { MilkRunBase } from '@src/features/XIT/DISPATCH/utils';
import { planRouteLoads } from './route-load';

vi.mock('@src/features/XIT/DISPATCH/utils', () => ({
  baseDailyAmount: (siteId: string) => (siteId === 'a' ? { FE: 10 } : { FE: -5 }),
  materialSizeOf: () => ({ weight: 1, volume: 1 }),
}));

const cargo = { weightCapacity: 5000, volumeCapacity: 5000 } as PrunApi.Store;

function bases() {
  return [
    { naturalId: 'A-1', days: 4, bill: {}, site: { siteId: 'a' } },
    { naturalId: 'B-1', days: 4, bill: { FE: 20 }, site: { siteId: 'b' } },
  ] as unknown as MilkRunBase[];
}

describe('output left at a base', () => {
  it('picks nothing up there and does not supply later stops from it', () => {
    const taken = planRouteLoads(bases(), cargo, true);
    expect(taken.loadedByStop.get('A-1')?.FE ?? 0).toBeGreaterThan(0);
    expect(taken.sourced.FE ?? 0).toBeGreaterThan(0);

    const kept = planRouteLoads(bases(), cargo, true, new Set(['A-1']));
    expect(kept.loadedByStop.get('A-1')?.FE ?? 0).toBe(0);
    expect(kept.sourced.FE ?? 0).toBe(0);
  });
});
