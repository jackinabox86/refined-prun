<script setup lang="ts">
import PrunButton from '@src/components/PrunButton.vue';
import ExecuteStoredPackage from '@src/features/XIT/AGENT/ExecuteStoredPackage.vue';
import { agentReadyPackages } from '@src/features/XIT/ACT/agent-sync';
import { deserializeStorage } from '@src/features/XIT/ACT/actions/utils';
import { agentBaseDest } from '@src/features/XIT/AGENT/package-for-agent-run';
import { nextReadyMessageId, readyMessageIds } from '@src/features/XIT/AGENT/execute-all';
import { getPlanetBurn } from '@src/core/burn';
import { sitesStore } from '@src/infrastructure/prun-api/data/sites';

// Snapshot once, like ExecuteStoredPackage: finished acts drop out of agentReadyPackages.
const queue = readyMessageIds(agentReadyPackages.value);
const current = ref(queue[0]);

// Request the burn of every base in the queue now, as part of the EXECUTE ALL click,
// so moving on to a later act sends nothing to the server on its own.
for (const entry of agentReadyPackages.value) {
  if (!entry.ready) {
    continue;
  }
  const store = deserializeStorage(agentBaseDest(entry.pkg, undefined));
  if (store?.type === 'STORE') {
    getPlanetBurn(sitesStore.getById(store.addressableId));
  }
}

const next = computed(() =>
  current.value === undefined
    ? undefined
    : nextReadyMessageId(queue, current.value, agentReadyPackages.value),
);

function goToNext() {
  if (next.value !== undefined) {
    current.value = next.value;
  }
}

// Keeps act-auto-close from closing the buffer before the last act.
function hasNext() {
  return next.value !== undefined;
}

// A run that asks to keep its buffer (a skipped SFC leaves a staged flight in the
// companion pane) waits for the player to press NEXT ACT.
function onCompleted(keepBufferOpen: boolean) {
  if (!keepBufferOpen) {
    goToNext();
  }
}
</script>

<template>
  <div v-if="current === undefined">No open acts. Refresh XIT AGENT and try again.</div>
  <div v-else :class="$style.root">
    <div :class="$style.progress">Act {{ queue.indexOf(current) + 1 }} of {{ queue.length }}</div>
    <div :class="$style.act">
      <ExecuteStoredPackage
        :key="current"
        :message-id="current"
        auto-start
        :keep-open-on-complete="hasNext"
        :completed="onCompleted">
        <template #idle-actions>
          <PrunButton v-if="next !== undefined" dark @click="goToNext">NEXT ACT</PrunButton>
        </template>
      </ExecuteStoredPackage>
    </div>
  </div>
</template>

<style module>
.root {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.progress {
  margin-left: 5px;
  margin-top: 5px;
}

.act {
  flex: 1;
  min-height: 0;
}
</style>
