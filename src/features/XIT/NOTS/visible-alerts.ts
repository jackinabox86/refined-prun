import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { notificationConfigStore } from '@src/infrastructure/prun-api/data/notification-config';
import { context } from '@src/infrastructure/prun-api/data/screens';
import { companyContextId } from '@src/infrastructure/prun-api/data/user-data';
import { type AlertCategoryId, getAlertCategory } from '@src/core/alert-types';

// The same notifications the game's panel lists: the active context's, without
// the types the player turned off. Newest first.
const visibleAlerts = computed(() => {
  const contextId = context.value ?? companyContextId.value;
  const disabledTypes = notificationConfigStore.disabledTypes.value;
  return alertsStore.all.value
    ?.filter(x => x.contextId === contextId && !disabledTypes.has(x.type))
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
