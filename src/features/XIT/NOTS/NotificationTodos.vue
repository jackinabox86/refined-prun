<script setup lang="ts">
import TaskList from '@src/features/XIT/TODO/TaskList.vue';
import {
  ensureNotificationTodoList,
  getNotificationTodoList,
} from '@src/features/XIT/TODO/notification-todos';

ensureNotificationTodoList();

const list = computed(() => getNotificationTodoList());
</script>

<template>
  <TaskList v-if="list" :list="list" />
</template>
