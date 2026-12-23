import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { notificationConfigStore } from '@src/infrastructure/prun-api/data/notification-config';
import { context } from '@src/infrastructure/prun-api/data/screens';
import { companyContextId } from '@src/infrastructure/prun-api/data/user-data';
import { type AlertCategoryId, getAlertCategory } from '@src/core/alert-types';
import { userData } from '@src/store/user-data';

const contextId = computed(() => context.value ?? companyContextId.value);

// The same notifications the game's panel lists: the active context's, without
// the types the player turned off. Newest first.
const visibleAlerts = computed(() => {
  const disabledTypes = notificationConfigStore.disabledTypes.value;
  return alertsStore.all.value
    ?.filter(x => x.contextId === contextId.value && !disabledTypes.has(x.type))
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

// The game can only mark every notification seen at once, so each tab remembers
// what the player has viewed in it. A read notification is never new.
export function getNewAlertCount(category: AlertCategoryId) {
  const viewedAt = userData.notsViewed[contextId.value ?? '']?.[category] ?? 0;
  return alertsByCategory.value?.[category].filter(x => !x.read && x.time.timestamp > viewedAt)
    .length;
}

export function markCategoryViewed(category: AlertCategoryId) {
  const newest = alertsByCategory.value?.[category][0];
  if (newest !== undefined) {
    (userData.notsViewed[newest.contextId] ??= {})[category] = newest.time.timestamp;
  }
}
