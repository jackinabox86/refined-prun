<script setup lang="ts">
import Active from '@src/components/forms/Active.vue';
import RadioItem from '@src/components/forms/RadioItem.vue';
import { Config } from '@src/features/XIT/ACT/material-groups/ship-repair/config';
import {
  getRepairableShips,
  shipRepairStation,
} from '@src/features/XIT/ACT/material-groups/ship-repair/bill';
import { percent1 } from '@src/utils/format';

const { config } = defineProps<{ data: UserData.MaterialGroupData; config: Config }>();

const ships = computed(() => getRepairableShips());

// Every damaged ship starts selected. The player's own picks are left alone after that.
watchEffect(() => {
  if (config.ships === undefined && ships.value.length > 0) {
    config.ships = ships.value.map(x => x.id);
  }
});

function toggle(id: string, selected: boolean | undefined) {
  const others = (config.ships ?? []).filter(x => x !== id);
  config.ships = selected ? [...others, id] : others;
}
</script>

<template>
  <div v-if="ships.length === 0">No ships docked at {{ shipRepairStation }} need repairs.</div>
  <form v-else>
    <Active v-for="ship in ships" :key="ship.id" :label="ship.name ?? ship.registration">
      <RadioItem
        :model-value="config.ships?.includes(ship.id) ?? false"
        @update:model-value="x => toggle(ship.id, x)">
        repair ({{ percent1(ship.condition) }})
      </RadioItem>
    </Active>
  </form>
</template>
