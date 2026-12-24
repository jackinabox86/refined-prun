<script setup lang="ts">
import { getTabColumns } from '@src/components/tab-columns';

export interface Tab {
  id: string;
  label: string;
  // Shown in yellow after the label, unless it is zero.
  count?: number;
  component: Component;
}

const { tabs, fillWidth } = defineProps<{
  tabs: Tab[];
  // Stretches the tabs over the full width, in even rows when they have to wrap.
  fillWidth?: boolean;
}>();

const $style = useCssModule();

const model = defineModel<Tab>({
  required: true,
});

const tabRow = useTemplateRef<HTMLDivElement>('tab-row');
const columns = ref(tabs.length);

function updateColumns() {
  const row = tabRow.value;
  if (row) {
    columns.value = getTabColumns(_$$(row, C.Tabs.tab).map(getTabWidth), row.clientWidth);
  }
}

// A stretched tab is wider than it needs to be, so measure its text.
function getTabWidth(tab: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(tab);
  const { paddingLeft, paddingRight } = getComputedStyle(tab);
  const { marginRight } = getComputedStyle(tab.parentElement!);
  return (
    range.getBoundingClientRect().width +
    parseFloat(paddingLeft) +
    parseFloat(paddingRight) +
    parseFloat(marginRight)
  );
}

if (fillWidth) {
  const resizeObserver = new ResizeObserver(updateColumns);
  onMounted(() => resizeObserver.observe(tabRow.value!));
  onUnmounted(() => resizeObserver.disconnect());
  watch(() => tabs.map(x => `${x.label} ${x.count}`).join(), updateColumns, { flush: 'post' });
}
</script>

<template>
  <div :class="C.Tabs.component">
    <div
      ref="tab-row"
      :class="[C.Tabs.tabs, { [$style.fillWidth]: fillWidth }]"
      :style="fillWidth ? { gridTemplateColumns: `repeat(${columns}, auto)` } : undefined">
      <div v-for="tab in tabs" :key="tab.id" :class="C.Tabs.header" @click="model = tab">
        <template v-if="model.id === tab.id">
          <a :class="[C.Tabs.tabActive, C.Tabs.tab, C.fonts.fontRegular, C.type.typeRegular]">
            {{ tab.label }}
            <span v-if="tab.count" :class="$style.count">({{ tab.count }})</span>
          </a>
          <div
            :class="[
              C.Tabs.toggleIndicator,
              C.Tabs.toggleIndicatorActive,
              C.effects.shadowPrimary,
            ]" />
        </template>
        <template v-else>
          <a :class="[C.Tabs.tab, C.fonts.fontRegular, C.type.typeRegular]">
            {{ tab.label }}
            <span v-if="tab.count" :class="$style.count">({{ tab.count }})</span>
          </a>
          <div :class="[C.Tabs.toggleIndicator]" />
        </template>
      </div>
    </div>
    <article :class="C.Tabs.content">
      <div>
        <component :is="model.component" />
      </div>
    </article>
  </div>
</template>

<style module>
.fillWidth {
  display: grid;
  text-align: center;
  white-space: nowrap;
}

.count {
  color: #f7a600;
}
</style>
