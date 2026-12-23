import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { userDataStore } from '@src/infrastructure/prun-api/data/user-data';

const reachableContextIds = computed(() => new Set(userDataStore.contexts.map(x => x.id)));

export const reachableAlerts = computed(() =>
  alertsStore.all.value?.filter(x => reachableContextIds.value.has(x.contextId)),
);

export const unseenGovernmentAlertCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const context of userDataStore.contexts) {
    if (context.type === 'GOVERNMENT') {
      counts.set(context.id, 0);
    }
  }
  for (const alert of alertsStore.all.value ?? []) {
    const count = counts.get(alert.contextId);
    if (count !== undefined && !alert.seen) {
      counts.set(alert.contextId, count + 1);
    }
  }
  return counts;
});
