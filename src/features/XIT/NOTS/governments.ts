import { unseenGovernmentAlertCounts } from '@src/core/alerts';
import { contextNames } from '@src/infrastructure/prun-ui/context-names';

// Governments with unseen notifications come first, each group by name.
export const governments = computed(() => {
  const counts = unseenGovernmentAlertCounts.value;
  const sorted = [...contextNames]
    .filter(([id]) => counts.has(id))
    .map(([id, name]) => ({ id, name, unseenCount: counts.get(id) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...sorted.filter(x => x.unseenCount > 0), ...sorted.filter(x => x.unseenCount === 0)];
});
