<script setup lang="ts">
import ActionBar from '@src/components/ActionBar.vue';
import PrunButton from '@src/components/PrunButton.vue';
import ExecuteActionPackage from '@src/features/XIT/ACT/ExecuteActionPackage.vue';
import { restockPackage } from '@src/features/XIT/ROUTE/restock-package';
import { keepRestockSnapshot, takeRestockSnapshot } from '@src/features/XIT/ROUTE/restock-snapshot';
import { markRestocked } from '@src/features/XIT/ROUTE/cx-route-reserve';
import { useMinBufferHeight } from '@src/hooks/use-min-buffer-height';
import { useXitParameters } from '@src/hooks/use-xit-parameters';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';

useMinBufferHeight();

// ROUTEBURN opens this for one exchange; with no parameter every exchange restocks.
const exchange = useXitParameters()[0];

// Taken once when the buffer opens, so the package does not change under a run.
const snapshot = takeRestockSnapshot(Date.now(), exchange);
const origins = snapshot.origins;
const pkg = restockPackage(origins);
const snapshotId = keepRestockSnapshot(snapshot);

function openLog() {
  showBuffer(['XIT RESTOCKLOG', exchange, snapshotId].filter(x => x !== undefined).join(' '));
}

// A finished run starts the window the route reserve holds stock for.
function afterExecute() {
  markRestocked(
    origins.filter(x => Object.keys(x.materials).length > 0).map(x => x.exchange),
    Date.now(),
  );
}
</script>

<template>
  <div :class="$style.root">
    <ActionBar :class="$style.logBar">
      <PrunButton neutral @click="openLog">WHY THESE AMOUNTS?</PrunButton>
    </ActionBar>
    <div v-if="pkg.actions.length === 0">
      No exchange origin has a running route lap within the resupply days.
    </div>
    <ExecuteActionPackage v-else :pkg="pkg" :after-execute="afterExecute" :class="$style.package" />
  </div>
</template>

<style module>
.root {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.logBar {
  flex-shrink: 0;
  justify-content: flex-end;
}

/* Without this, a long log keeps the package at full height and pushes ACT out of the tile. */
.package {
  min-height: 0;
}
</style>
