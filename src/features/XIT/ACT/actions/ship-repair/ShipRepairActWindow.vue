<script setup lang="ts">
import ExecuteActionPackage from '@src/features/XIT/ACT/ExecuteActionPackage.vue';
import { shipRepairPackage } from '@src/features/XIT/ACT/actions/ship-repair/ship-repair-package';
</script>

<template>
  <ExecuteActionPackage :pkg="shipRepairPackage" />
</template>
