<script setup lang="ts">
import ActionBar from '@src/components/ActionBar.vue';
import PrunButton from '@src/components/PrunButton.vue';
import {
  markNotificationsRead,
  markNotificationsSeen,
} from '@src/infrastructure/prun-ui/notification-mark-read';

defineProps<{ alerts: PrunApi.Alert[] }>();
</script>

<template>
  <ActionBar>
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
