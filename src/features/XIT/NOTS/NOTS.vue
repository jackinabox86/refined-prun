<script setup lang="ts">
import Tabs, { type Tab } from '@src/components/Tabs.vue';
import GovernmentDropdown from '@src/features/XIT/NOTS/GovernmentDropdown.vue';
import NotificationActions from '@src/features/XIT/NOTS/NotificationActions.vue';
import NotificationList from '@src/features/XIT/NOTS/NotificationList.vue';
import NotificationTodos from '@src/features/XIT/NOTS/NotificationTodos.vue';
import { governments } from '@src/features/XIT/NOTS/governments';
import { getWindowView, setWindowView } from '@src/features/XIT/NOTS/window-view';
import { alertsByCategory, getUnseenCount } from '@src/features/XIT/NOTS/visible-alerts';
import { getNotificationTodoList } from '@src/features/XIT/TODO/notification-todos';
import { alertCategories } from '@src/core/alert-types';
import { useTile } from '@src/hooks/use-tile';
import { useXitParameters } from '@src/hooks/use-xit-parameters';
import { markNotificationsSeen } from '@src/infrastructure/prun-ui/notification-mark-read';
import { useTileState } from '@src/store/user-data-tiles';

const tile = useTile();
const parameters = useXitParameters();
const savedView = getWindowView(tile.window);

// The component objects must keep their identity, or a changed count would
// remount the open tab.
const categoryTabs = alertCategories.map(x => ({
  ...x,
  component: () => h(NotificationList, { category: x.id }),
}));

const todoCount = computed(
  () => getNotificationTodoList()?.tasks.filter(x => x.completed !== true).length ?? 0,
);

const tabs = computed<Tab[]>(() => [
  ...categoryTabs.map(x => ({ ...x, count: getUnseenCount(x.id) })),
  {
    id: 'TODO',
    label: todoCount.value > 0 ? `To-Do - ${todoCount.value}` : 'To-Do',
    component: NotificationTodos,
  },
]);

const parameterTab = tabs.value.find(x => x.id === parameters[0]?.toUpperCase());
const tabId = useTileState('tab', parameterTab?.id ?? tabs.value[0].id);
if (savedView !== undefined) {
  tabId.value = savedView.tabId;
}

const activeTab = computed({
  get: () => tabs.value.find(x => x.id === tabId.value) ?? tabs.value[0],
  set: x => {
    if (x.id !== activeTab.value.id) {
      markActiveTabSeen();
    }
    tabId.value = x.id;
    setWindowView(tile.window, { tabId: x.id });
  },
});

// Empty in the to-do tab.
const activeAlerts = computed(() => {
  const category = alertCategories.find(x => x.id === activeTab.value.id);
  return (category && alertsByCategory.value?.[category.id]) ?? [];
});

function markActiveTabSeen() {
  void markNotificationsSeen(activeAlerts.value);
}

onUnmounted(() => {
  // Opening a companion remounts this panel in the same window. The player is
  // still on the tab then.
  if (!tile.window?.isConnected) {
    markActiveTabSeen();
  }
});
</script>

<template>
  <div :class="$style.root">
    <Tabs v-model="activeTab" :tabs="tabs" fill-width :class="$style.tabs" />
    <div v-if="governments.length > 0 || activeAlerts.length > 0" :class="$style.footer">
      <GovernmentDropdown v-if="governments.length > 0" />
      <NotificationActions
        v-if="activeAlerts.length > 0"
        :alerts="activeAlerts"
        :class="$style.actions" />
    </div>
  </div>
</template>

<style module>
.root {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.tabs {
  flex: 1 0 auto;
}

.footer {
  position: sticky;
  bottom: 0;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  background-color: #222222;
}

.actions {
  margin-left: auto;
}
</style>
