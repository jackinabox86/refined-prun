<script setup lang="ts">
import Tabs, { type Tab } from '@src/components/Tabs.vue';
import NotificationList from '@src/features/XIT/NOTS/NotificationList.vue';
import NotificationTodos from '@src/features/XIT/NOTS/NotificationTodos.vue';
import { getWindowView, setWindowView } from '@src/features/XIT/NOTS/window-view';
import { alertsByCategory } from '@src/features/XIT/NOTS/visible-alerts';
import { getNotificationTodoList } from '@src/features/XIT/TODO/notification-todos';
import { alertCategories } from '@src/core/alert-types';
import { useTile } from '@src/hooks/use-tile';
import { useXitParameters } from '@src/hooks/use-xit-parameters';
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
    label: withCount(x.label, alertsByCategory.value?.[x.id].filter(y => !y.seen).length),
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
    tabId.value = x.id;
    saveView();
  },
});

const root = useTemplateRef<HTMLDivElement>('root');
let scrollView: Element | null | undefined;

function saveView() {
  setWindowView(tile.window, { tabId: tabId.value, scrollTop: scrollView?.scrollTop ?? 0 });
}

onMounted(() => {
  scrollView = root.value?.closest(`.${C.ScrollView.view}`);
  if (scrollView && savedView !== undefined) {
    scrollView.scrollTop = savedView.scrollTop;
  }
  scrollView?.addEventListener('scroll', saveView);
});

onBeforeUnmount(() => scrollView?.removeEventListener('scroll', saveView));
</script>

<template>
  <div ref="root">
    <Tabs v-model="activeTab" :tabs="tabs" />
  </div>
</template>
