import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { notificationConfigStore } from '@src/infrastructure/prun-api/data/notification-config';
import { activeContextId } from '@src/infrastructure/prun-api/data/active-context';
import { type AlertCategoryId, getAlertCategory } from '@src/core/alert-types';

// The same notifications the game's panel lists: the active context's, without
// the types the player turned off. Newest first.
const visibleAlerts = computed(() => {
  const disabledTypes = notificationConfigStore.disabledTypes.value;
  return alertsStore.all.value
    ?.filter(x => x.contextId === activeContextId.value && !disabledTypes.has(x.type))
    .sort((a, b) => b.time.timestamp - a.time.timestamp);
});

export const alertsByCategory = computed(() => {
  const alerts = visibleAlerts.value;
  if (alerts === undefined) {
    return undefined;
  }
  const result: Record<AlertCategoryId, PrunApi.Alert[]> = {
    CONTRACTS: [],
    MARKET: [],
    BASES: [],
    FLEET: [],
    WORLD: [],
  };
  for (const alert of alerts) {
    result[getAlertCategory(alert.type)].push(alert);
  }
  return result;
});

export function getUnseenCount(category: AlertCategoryId) {
  return alertsByCategory.value?.[category].filter(x => !x.seen).length;
}
