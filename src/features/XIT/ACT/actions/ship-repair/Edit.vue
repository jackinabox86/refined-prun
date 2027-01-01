<script setup lang="ts">
import Passive from '@src/components/forms/Passive.vue';

defineProps<{
  action: UserData.ActionData;
  pkg: UserData.ActionPackageData;
}>();

function validate() {
  return true;
}

function save() {}

defineExpose({ validate, save });
</script>

<template>
  <Passive label="Ships">Picked on execution</Passive>
</template>
