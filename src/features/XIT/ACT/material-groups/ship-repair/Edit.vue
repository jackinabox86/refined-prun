<script setup lang="ts">
import Active from '@src/components/forms/Active.vue';
import SelectInput from '@src/components/forms/SelectInput.vue';
import { shipRepairExchanges } from '@src/features/XIT/ACT/material-groups/ship-repair/bill';

const { group } = defineProps<{ group: UserData.MaterialGroupData }>();

const stations = shipRepairExchanges.map(x => x.station);
const station = ref(group.planet ?? stations[0]);

function validate() {
  return true;
}

function save() {
  group.planet = station.value;
}

defineExpose({ validate, save });
</script>

<template>
  <Active label="Exchange" tooltip="The ships docked there are picked on execution.">
    <SelectInput v-model="station" :options="stations" />
  </Active>
</template>
