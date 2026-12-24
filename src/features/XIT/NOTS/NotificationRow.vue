<script setup lang="ts">
import fa from '@src/utils/font-awesome.module.css';
import dayjs from 'dayjs';
import { getAlertCommand } from '@src/core/alert-command';
import { getAlertTextParts } from '@src/core/alert-text';
import { getAlertCategory, getAlertTypeLabel, unknownAlertTypeLabel } from '@src/core/alert-types';
import {
  getNotificationTodo,
  toggleNotificationTodo,
} from '@src/features/XIT/TODO/notification-todos';
import { getWindowView, setWindowView } from '@src/features/XIT/NOTS/window-view';
import { useTile } from '@src/hooks/use-tile';
import { openCompanionOrBuffer } from '@src/infrastructure/prun-ui/companion-buffer';
import { markNotificationRead } from '@src/infrastructure/prun-ui/notification-mark-read';
import { timestampEachMinute } from '@src/utils/dayjs';
import { sleep } from '@src/utils/sleep';

const { alert } = defineProps<{ alert: PrunApi.Alert }>();

const $style = useCssModule();
const tile = useTile();

const label = computed(() => getAlertTypeLabel(alert.type) ?? unknownAlertTypeLabel);
const command = computed(() => getAlertCommand(alert));
const time = computed(() => dayjs(alert.time.timestamp).from(timestampEachMinute.value));
// Nearly every market notification names the same few exchanges.
const highlightPlaces = computed(() => getAlertCategory(alert.type) !== 'MARKET');
const isTodo = computed(() => getNotificationTodo(alert.id) !== undefined);

// The unseen class has no color of its own. The game pairs it with the effect.
const indicatorClass = computed(() => {
  if (!alert.seen) {
    return [C.AlertListItem.indicatorUnseen, C.effects.shadowPulseSuccess];
  }
  return alert.read
    ? C.AlertListItem.indicatorRead
    : [C.AlertListItem.indicatorUnread, C.effects.shadowSecondary];
});

const row = useTemplateRef<HTMLDivElement>('row');

onMounted(async () => {
  if (getWindowView(tile.window)?.alertId !== alert.id) {
    return;
  }
  // The new tile gets its size after this panel mounts.
  await sleep(0);
  row.value?.scrollIntoView({ block: 'nearest' });
});

async function onClick(ev: MouseEvent) {
  if (command.value !== undefined) {
    setWindowView(tile.window, { tabId: getAlertCategory(alert.type), alertId: alert.id });
    await openCompanionOrBuffer(tile, command.value, ev);
  }
  await markNotificationRead(alert.id);
}
</script>

<template>
  <!-- Shift-mousedown would extend the page's text selection to this row. -->
  <div ref="row" :class="C.AlertListItem.container" @mousedown.shift.prevent @click="onClick">
    <div :class="[C.AlertListItem.indicator, indicatorClass]" />
    <div :class="[C.AlertListItem.content, $style.content]">
      <div :class="$style.label" :style="{ color: label.color }">{{ label.label }}</div>
      <div :class="$style.text">
        <span
          v-for="(part, i) in getAlertTextParts(alert)"
          :key="i"
          :class="{ [$style.place]: part.isPlace && highlightPlaces }"
          >{{ part.text }}</span
        >
        <span :class="C.AlertListItem.time">{{ time }}</span>
      </div>
      <div
        :class="[$style.todo, { [$style.todoAdded]: isTodo }]"
        :data-tooltip="isTodo ? 'Remove from to-do' : 'Add to to-do'"
        data-tooltip-position="left"
        @click.stop="toggleNotificationTodo(alert)">
        <div :class="isTodo ? fa.solid : fa.regular">{{ '\uf14a' }}</div>
      </div>
    </div>
  </div>
</template>

<style module>
.content {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}

.todo {
  flex-shrink: 0;
  margin: -6px -10px -4px 0;
  padding: 6px 10px 4px 8px;
  font-size: 13px;
  color: #787878;
  cursor: pointer;
  transition: color 0.2s ease-in-out;
}

.todo:hover {
  color: #bbb;
}

.todoAdded,
.todoAdded:hover {
  color: #f7a600;
}

.label {
  flex: 0 0 65px;
  text-transform: uppercase;
}

.place {
  color: #f7a600;
}

.text {
  flex: 1;
  min-width: 0;
}
</style>
