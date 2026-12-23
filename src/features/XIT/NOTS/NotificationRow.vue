<script setup lang="ts">
import fa from '@src/utils/font-awesome.module.css';
import dayjs from 'dayjs';
import { getAlertCommand } from '@src/core/alert-command';
import { getAlertText } from '@src/core/alert-text';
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
const isTodo = computed(() => getNotificationTodo(alert.id) !== undefined);

const indicatorClass = computed(() => {
  if (!alert.seen) {
    return C.AlertListItem.indicatorUnseen;
  }
  return alert.read ? C.AlertListItem.indicatorRead : C.AlertListItem.indicatorUnread;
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
      <div
        :class="[$style.todo, { [$style.todoAdded]: isTodo }]"
        :data-tooltip="isTodo ? 'Remove from to-do' : 'Add to to-do'"
        data-tooltip-position="right"
        @click.stop="toggleNotificationTodo(alert)">
        <div :class="[fa.regular, $style.circle]">{{ '\uf111' }}</div>
        <div :class="[isTodo ? fa.solid : fa.regular, $style.mark]">{{ '\uf058' }}</div>
      </div>
      <div :class="$style.label" :style="{ color: label.color }">{{ label.label }}</div>
      <div :class="$style.text">
        {{ getAlertText(alert) }}
        <span :class="C.AlertListItem.time">{{ time }}</span>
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
  display: grid;
  flex-shrink: 0;
  margin: -6px 0 -4px -10px;
  padding: 6px 8px 4px 10px;
  font-size: 13px;
  cursor: pointer;
}

.circle,
.mark {
  grid-area: 1 / 1;
}

.mark {
  opacity: 0;
  transition: opacity 0.2s ease-in-out;
}

.todo:hover .mark {
  opacity: 1;
}

.todoAdded {
  color: #f7a600;
}

.todoAdded .mark {
  opacity: 1;
}

.label {
  flex: 0 0 65px;
  text-transform: uppercase;
}

.text {
  flex: 1;
  min-width: 0;
}
</style>
