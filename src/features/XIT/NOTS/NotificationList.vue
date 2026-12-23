<script setup lang="ts">
import LoadingSpinner from '@src/components/LoadingSpinner.vue';
import NotificationRow from '@src/features/XIT/NOTS/NotificationRow.vue';
import { alertsByCategory } from '@src/features/XIT/NOTS/visible-alerts';
import type { AlertCategoryId } from '@src/core/alert-types';

const { category } = defineProps<{ category: AlertCategoryId }>();

const alerts = computed(() => alertsByCategory.value?.[category]);
</script>

<template>
  <LoadingSpinner v-if="alerts === undefined" />
  <div v-else-if="alerts.length === 0" :class="$style.empty">No notifications.</div>
  <template v-else>
    <NotificationRow v-for="alert in alerts" :key="alert.id" :alert="alert" />
  </template>
</template>

<style module>
.empty {
  padding: 10px;
  color: #787878;
}
</style>
