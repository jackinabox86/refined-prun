<script setup lang="ts">
import Active from '@src/components/forms/Active.vue';
import RadioItem from '@src/components/forms/RadioItem.vue';
import { Config } from '@src/features/XIT/ACT/material-groups/ship-repair/config';
import { getRepairableShips } from '@src/features/XIT/ACT/material-groups/ship-repair/bill';
import { percent1 } from '@src/utils/format';

const { data, config } = defineProps<{ data: UserData.MaterialGroupData; config: Config }>();

const ships = computed(() => getRepairableShips(data.planet));

function toggle(id: string, selected: boolean | undefined) {
  const others = (config.ships ?? []).filter(x => x !== id);
  config.ships = selected ? [...others, id] : others;
}
</script>

<template>
  <form>
    <Active v-for="ship in ships" :key="ship.id" :label="ship.name ?? ship.registration">
      <RadioItem
        :model-value="config.ships?.includes(ship.id) ?? false"
        @update:model-value="x => toggle(ship.id, x)">
        repair ({{ percent1(ship.condition) }})
      </RadioItem>
    </Active>
  </form>
</template>
