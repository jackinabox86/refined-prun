<script setup lang="ts">
import Tabs, { type Tab } from '@src/components/Tabs.vue';
import NotificationList from '@src/features/XIT/NOTS/NotificationList.vue';
import NotificationTodos from '@src/features/XIT/NOTS/NotificationTodos.vue';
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

const tabs = computed<Tab[]>(() => [
  ...categoryTabs.map(x => ({
    ...x,
    label: withCount(x.label, getUnseenCount(x.id)),
  })),
  {
    id: 'TODO',
    label: withCount(
      'To-do',
      getNotificationTodoList()?.tasks.filter(x => x.completed !== true).length,
    ),
    component: NotificationTodos,
  },
]);

function withCount(label: string, count = 0) {
  return count > 0 ? `${label} (${count})` : label;
}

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

function markActiveTabSeen() {
  const category = alertCategories.find(x => x.id === activeTab.value.id);
  if (category !== undefined) {
    void markNotificationsSeen(alertsByCategory.value?.[category.id] ?? []);
  }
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
  <Tabs v-model="activeTab" :tabs="tabs" fill-width />
</template>
