<script setup lang="ts">
import ExecuteActionPackage from '@src/features/XIT/ACT/ExecuteActionPackage.vue';
import { shipRepairPackage } from '@src/features/XIT/ACT/actions/ship-repair/ship-repair-package';
import { useMinBufferHeight } from '@src/hooks/use-min-buffer-height';

useMinBufferHeight();
</script>

<template>
  <ExecuteActionPackage :pkg="shipRepairPackage" />
</template>
