<script setup lang="ts">
import RadioItem from '@src/components/forms/RadioItem.vue';
import { Config } from '@src/features/XIT/ACT/actions/ship-repair/config';
import { getShipRows } from '@src/features/XIT/ACT/actions/ship-repair/repairable-ships';
import { getFltStatusDestination } from '@src/features/XIT/FLT/status-destination';
import { flightsStore } from '@src/infrastructure/prun-api/data/flights';
import { percent1 } from '@src/utils/format';

const { config } = defineProps<{ data: UserData.ActionData; config: Config }>();

const rows = computed(() => getShipRows());

function getLocation(ship: PrunApi.Ship) {
  if (ship.flightId === null) {
    return getFltStatusDestination(ship.address ?? undefined).name;
  }
  const destination = flightsStore.getById(ship.flightId)?.destination;
  return `In flight to ${getFltStatusDestination(destination).name || 'unknown'}`;
}

function toggle(id: string, selected: boolean | undefined) {
  const others = (config.ships ?? []).filter(x => x !== id);
  config.ships = selected ? [...others, id] : others;
}
</script>

<template>
  <table>
    <thead>
      <tr>
        <th>Ship</th>
        <th>Location</th>
        <th>Condition</th>
        <th>Repair</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="{ ship, station } in rows" :key="ship.id">
        <td>{{ ship.name ?? ship.registration }}</td>
        <td>{{ getLocation(ship) }}</td>
        <td>{{ percent1(ship.condition) }}</td>
        <td v-if="station !== undefined">
          <RadioItem
            :model-value="config.ships?.includes(ship.id) ?? false"
            @update:model-value="x => toggle(ship.id, x)">
            repair
          </RadioItem>
        </td>
        <td v-else :class="$style.none">--</td>
      </tr>
    </tbody>
  </table>
</template>

<style module>
.none {
  text-align: center;
}
</style>
