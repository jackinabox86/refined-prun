<script setup lang="ts">
import ActionBar from '@src/components/ActionBar.vue';
import LoadingSpinner from '@src/components/LoadingSpinner.vue';
import PrunButton from '@src/components/PrunButton.vue';
import NotificationRow from '@src/features/XIT/NOTS/NotificationRow.vue';
import { alertsByCategory } from '@src/features/XIT/NOTS/visible-alerts';
import type { AlertCategoryId } from '@src/core/alert-types';
import {
  markNotificationsRead,
  markNotificationsSeen,
} from '@src/infrastructure/prun-ui/notification-mark-read';

const { category } = defineProps<{ category: AlertCategoryId }>();

const alerts = computed(() => alertsByCategory.value?.[category]);
</script>

<template>
  <LoadingSpinner v-if="alerts === undefined" />
  <div v-else-if="alerts.length === 0" :class="$style.empty">No notifications.</div>
  <template v-else>
    <NotificationRow v-for="alert in alerts" :key="alert.id" :alert="alert" />
    <ActionBar :class="$style.actions">
      <PrunButton
        primary
        :disabled="alerts.every(x => x.read)"
        @click="markNotificationsRead(alerts)">
        {{ L.NotificationsPanel.link.markAllAsRead() }}
      </PrunButton>
      <PrunButton
        primary
        :disabled="alerts.every(x => x.seen)"
        @click="markNotificationsSeen(alerts)">
        {{ L.NotificationsPanel.link.markAllAsSeen() }}
      </PrunButton>
    </ActionBar>
  </template>
</template>

<style module>
.empty {
  padding: 10px;
  color: #787878;
}

.actions {
  position: sticky;
  bottom: 0;
  background-color: #222222;
}
</style>
