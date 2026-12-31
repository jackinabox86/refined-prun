<script setup lang="ts">
import Active from '@src/components/forms/Active.vue';
import SelectInput from '@src/components/forms/SelectInput.vue';

const { action, pkg } = defineProps<{
  action: UserData.ActionData;
  pkg: UserData.ActionPackageData;
}>();

const materialGroups = computed(() =>
  pkg.groups.filter(x => x.type === 'Ship Repair').map(x => x.name!),
);
const materialGroup = ref(action.group ?? materialGroups.value[0]);
const materialGroupError = ref(false);

function validate() {
  materialGroupError.value = !materialGroup.value;
  return !materialGroupError.value;
}

function save() {
  action.group = materialGroup.value;
}

defineExpose({ validate, save });
</script>

<template>
  <Active label="Ship Repair Group" :error="materialGroupError">
    <SelectInput v-model="materialGroup" :options="materialGroups" />
  </Active>
</template>
