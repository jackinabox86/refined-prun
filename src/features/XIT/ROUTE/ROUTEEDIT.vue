<script setup lang="ts">
import { vDraggable } from 'vue-draggable-plus';
import GripChar from '@src/components/grip/GripChar.vue';
import { grip } from '@src/components/grip';
import PrunButton from '@src/components/PrunButton.vue';
import RadioItem from '@src/components/forms/RadioItem.vue';
import {
  copyStep,
  copyStop,
  draftFrom,
  draftSpec,
  newStep,
  newStop,
  setStopTarget,
  stepProblem,
  stopTarget,
  unappliedDrafts,
  type DraftStop,
  type RouteDraft,
  type StepKind,
} from '@src/features/XIT/ROUTE/route-edit';
import RouteEditStep from '@src/features/XIT/ROUTE/RouteEditStep.vue';
import { openRtExec } from '@src/features/XIT/RTACT/open-rtexec';
import { changeLines, linkRoute, routeOps } from '@src/features/XIT/RTACT/route-diff';
import { savedRoute } from '@src/features/XIT/RTACT/route-apply';
import { buildRouteEditPackage } from '@src/features/XIT/RTACT/route-package';
import type { StoreTarget } from '@src/features/XIT/RTACT/route-spec';
import { useTile } from '@src/hooks/use-tile';
import { useXitParameters } from '@src/hooks/use-xit-parameters';
import {
  getEntityNameFromAddress,
  getEntityNaturalIdFromAddress,
} from '@src/infrastructure/prun-api/data/addresses';
import { materialsStore } from '@src/infrastructure/prun-api/data/materials';
import { planetsStore } from '@src/infrastructure/prun-api/data/planets';
import { request } from '@src/infrastructure/prun-api/data/request-hooks';
import { shipRoutesStore } from '@src/infrastructure/prun-api/data/ship-routes';
import { shipsStore } from '@src/infrastructure/prun-api/data/ships';
import { sitesStore } from '@src/infrastructure/prun-api/data/sites';
import { stationsStore } from '@src/infrastructure/prun-api/data/stations';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';

const tile = useTile();
const parameters = useXitParameters();

onMounted(() => {
  if (!shipRoutesStore.routesFetched.value) {
    request.savedRoutes();
  }
});

const selected = ref((parameters[0] ?? '').toUpperCase());
const choices = computed(() =>
  shipRoutesStore.routes.value
    .map(route => ({
      id: route.naturalId,
      label: route.name ? `${route.name} (${route.naturalId})` : route.naturalId,
      created: route.created.timestamp,
    }))
    .sort((a, b) => b.created - a.created),
);

const exists = computed(() => shipRoutesStore.getRoute(selected.value) !== undefined);
const source = computed(() => savedRoute(selected.value));
const draft = ref<RouteDraft>();

// Stops start collapsed.
const open = ref(new Set<string>());

const linked = computed(() =>
  source.value === undefined || draft.value === undefined
    ? undefined
    : linkRoute(source.value, draftSpec(draft.value)),
);
const ops = computed(() =>
  source.value === undefined || linked.value === undefined
    ? []
    : routeOps(source.value, linked.value),
);
// Follow the game until the player changes something here. After that, keep their edits until
// the game route matches them, which is also how the page settles after RTEXEC.
watch(
  [selected, source],
  ([id], [oldId]) => {
    if (id !== oldId) {
      open.value = new Set();
      draft.value = unappliedDrafts.get(id);
    }
    if (!unappliedDrafts.has(id) || ops.value.length === 0) {
      loadSaved();
    }
  },
  { immediate: true },
);

// Replacing the whole draft is a load. Anything else is the player's edit.
watch(
  draft,
  (now, before) => {
    if (now !== undefined && now === before) {
      unappliedDrafts.set(selected.value, now);
    }
  },
  { deep: true },
);

function loadSaved() {
  unappliedDrafts.delete(selected.value);
  const openStops = (draft.value?.stops ?? []).map(stop => open.value.has(stop.key));
  draft.value = source.value === undefined ? undefined : draftFrom(source.value);
  const stops = draft.value?.stops ?? [];
  open.value = new Set(stops.filter((_, i) => openStops[i]).map(stop => stop.key));
}

function toggle(stop: DraftStop) {
  if (!open.value.delete(stop.key)) {
    open.value.add(stop.key);
  }
}

const allOpen = computed(() => draft.value?.stops.every(x => open.value.has(x.key)) ?? false);

function toggleAll() {
  open.value = allOpen.value ? new Set() : new Set(draft.value?.stops.map(x => x.key));
}

const changes = computed(() =>
  source.value === undefined || linked.value === undefined || ops.value.length === 0
    ? []
    : changeLines(source.value, linked.value),
);
const showChanges = ref(false);

const changedStops = computed(
  () => new Set(ops.value.flatMap(op => ('stop' in op ? [op.stop] : []))),
);

const isMaterial = (ticker: string) => materialsStore.getByTicker(ticker) !== undefined;

function stopProblems(stop: DraftStop) {
  return stop.steps.filter(step => stepProblem(step, isMaterial) !== undefined).length;
}

const blocked = computed(() => {
  const current = draft.value;
  if (current === undefined || ops.value.length === 0) {
    return 'Nothing to change yet.';
  }
  if (current.stops.length === 0) {
    return 'Keep at least one stop.';
  }
  const bad = current.stops.findIndex(stop => stopProblems(stop) > 0);
  return bad >= 0 ? `Fix the marked steps at stop ${bad + 1}.` : undefined;
});

const ships = computed(() =>
  shipRoutesStore.all.value
    .filter(x => x.route.naturalId === selected.value)
    .map(x => {
      const ship = shipsStore.getById(x.shipId);
      return ship?.name ?? ship?.registration ?? 'A ship';
    }),
);

// A ship follows a copy of the route. The game refreshes that copy when a new loop starts.
const shipsNote = computed(
  () =>
    `${ships.value.join(', ')} on this route. Changes apply ${source.value?.loop === true ? 'from the next loop' : 'once assigned again'}.`,
);

function isStation(stop: DraftStop) {
  return findStation(stop.query) !== undefined;
}

function findStation(text: string) {
  return stationsStore.getByNaturalId(text) ?? stationsStore.getByName(text);
}

function label(stop: DraftStop) {
  const station = findStation(stop.query);
  if (station !== undefined) {
    return station.name;
  }
  const name = planetsStore.find(stop.query)?.name;
  return name === undefined || name === stop.query ? stop.query : `${name} (${stop.query})`;
}

const targetOptions: { value: StoreTarget; label: string }[] = [
  { value: 'base', label: 'base' },
  { value: 'warehouse', label: 'warehouse' },
  { value: 'both', label: 'both' },
];

function setBaseTargets(target: StoreTarget) {
  for (const stop of draft.value?.stops ?? []) {
    if (!isStation(stop)) {
      setStopTarget(stop, target);
    }
  }
}

function hasStoreStep(stop: DraftStop) {
  return stop.steps.some(step => 'target' in step);
}

function onStopTarget(stop: DraftStop, event: Event) {
  setStopTarget(stop, (event.target as HTMLSelectElement).value as StoreTarget);
}

const stepKinds: { value: StepKind; label: string }[] = [
  { value: 'load', label: 'Load' },
  { value: 'unload', label: 'Unload' },
  { value: 'unload-all', label: 'Unload all' },
  { value: 'refuel', label: 'Refuel' },
  { value: 'unload-fuel', label: 'Unload fuel' },
  { value: 'wait', label: 'Wait' },
  { value: 'load-shipment', label: 'Load shipment' },
  { value: 'unload-shipment', label: 'Unload shipment' },
];

function addStep(stop: DraftStop, kind: StepKind) {
  stop.steps.push(newStep(kind));
}

function duplicateStep(stop: DraftStop, index: number) {
  stop.steps.splice(index + 1, 0, copyStep(stop.steps[index]));
}

function duplicateStop(index: number) {
  const stops = draft.value?.stops;
  stops?.splice(index + 1, 0, copyStop(stops[index]));
}

// Own bases and the exchanges. Any other planet can be typed.
const places = computed(() => {
  const bases = (sitesStore.all.value ?? []).map(site => ({
    id: getEntityNaturalIdFromAddress(site.address) ?? '',
    name: getEntityNameFromAddress(site.address) ?? '',
  }));
  const stations = (stationsStore.all.value ?? []).map(station => ({
    id: getEntityNaturalIdFromAddress(station.address) ?? '',
    name: station.name,
  }));
  return [...bases, ...stations].filter(x => x.id.length > 0);
});
const placeText = ref('');
const placeError = ref('');
const placeList = `rpr-route-places-${tile.id}`;

function addStop() {
  const text = placeText.value.trim();
  const station = findStation(text) ?? stationsStore.getByNaturalId(text.toUpperCase());
  const planet = planetsStore.find(text);
  const query = station?.name ?? planet?.naturalId;
  if (query === undefined) {
    placeError.value = `No planet or exchange named "${text}".`;
    return;
  }
  placeError.value = '';
  placeText.value = '';
  const stop = newStop(query);
  draft.value?.stops.push(stop);
  open.value.add(stop.key);
}

function percentOf(value: number | undefined) {
  return Math.round((value ?? 0) * 100);
}

function setPercent(stop: DraftStop, key: 'fuelUsage' | 'reactorUsage', event: Event) {
  const input = event.target as HTMLInputElement;
  const value = Math.round(Number(input.value));
  if (Number.isFinite(value) && value >= 1 && value <= 100) {
    stop[key] = value / 100;
  }
  input.value = String(percentOf(stop[key]));
}

const error = ref('');

function apply() {
  if (draft.value === undefined || blocked.value !== undefined) {
    return;
  }
  const result = buildRouteEditPackage(location.hostname, selected.value, draftSpec(draft.value));
  if (!result.ok) {
    error.value = result.error;
    return;
  }
  openRtExec(tile, result.pkg);
}

const $style = useCssModule();
const stopDrag = {
  ...grip.draggable,
  draggable: `.${$style.stop}`,
  handle: `.${$style.stopGrip}`,
};
</script>

<template>
  <div :class="$style.layout">
    <div :class="[C.ComExOrdersPanel.filter, $style.bar]">
      <div :class="[C.FormComponent.input, C.forms.input, $style.field]">
        <div :class="[C.DynamicInput.dynamic, C.forms.dynamic, $style.field]">
          <select v-model="selected">
            <option value="" disabled>Game route</option>
            <option v-for="choice in choices" :key="choice.id" :value="choice.id">
              {{ choice.label }}
            </option>
          </select>
        </div>
      </div>
      <template v-if="draft">
        <PrunButton dark @click="showBuffer(`RT ${selected}`)">RT</PrunButton>
        <PrunButton dark @click="toggleAll">
          {{ allOpen ? 'COLLAPSE ALL' : 'EXPAND ALL' }}
        </PrunButton>
        <RadioItem v-model="draft.loop" horizontal>LOOP</RadioItem>
        <span
          data-tooltip="Sets where every load and unload at your planet stops takes from and puts to. Exchange stops keep theirs."
          data-tooltip-position="bottom">
          Planet stops use
        </span>
        <PrunButton
          v-for="option in targetOptions"
          :key="option.value"
          dark
          @click="setBaseTargets(option.value)">
          {{ option.label.toUpperCase() }}
        </PrunButton>
      </template>
    </div>
    <div v-if="draft" :class="[C.ComExOrdersPanel.filter, $style.bar]">
      <span :class="[$style.summary, changes.length > 0 && $style.changed]">
        {{ changes[0] ?? 'No changes' }}
      </span>
      <PrunButton dark :disabled="changes.length === 0" @click="showChanges = !showChanges">
        {{ showChanges ? 'HIDE LIST' : 'SHOW LIST' }}
      </PrunButton>
      <PrunButton dark :disabled="changes.length === 0" @click="loadSaved">UNDO ALL</PrunButton>
      <span :class="$style.gate" :data-tooltip="blocked" data-tooltip-position="left">
        <PrunButton primary :disabled="blocked !== undefined" @click="apply">RTEXEC</PrunButton>
      </span>
    </div>
    <p v-if="error" :class="$style.problem">{{ error }}</p>
    <p v-if="draft && ships.length > 0" :class="$style.note">{{ shipsNote }}</p>
    <div v-if="showChanges && changes.length > 0" :class="[$style.note, $style.changeList]">
      <div v-for="(line, i) in changes.slice(1)" :key="i">{{ line }}</div>
    </div>
    <p v-if="!shipRoutesStore.routesFetched.value" :class="$style.note">
      Loading the saved routes. If this stays, open RT once.
    </p>
    <p v-else-if="selected === ''" :class="$style.note">Pick a game route to edit.</p>
    <p v-else-if="!exists" :class="$style.note">{{ selected }} is not a saved game route.</p>
    <p v-else-if="!draft" :class="$style.note">
      {{ selected }} has a step this version cannot read, so it cannot be edited here.
    </p>
    <div v-if="draft" v-draggable="[draft.stops, stopDrag]">
      <div v-for="(stop, index) in draft.stops" :key="stop.key" :class="$style.stop">
        <div :class="$style.stopHeader" @click="toggle(stop)">
          <span :class="$style.stopGrip" @click.stop><GripChar /></span>
          <span :class="$style.arrow">{{ open.has(stop.key) ? '▾' : '▸' }}</span>
          <span :class="$style.stopName">
            {{ index + 1 }}. {{ label(stop) }}
            <span v-if="changedStops.has(index)" :class="$style.changed">*</span>
          </span>
          <span v-if="stopProblems(stop) > 0" :class="$style.problem">
            {{ stopProblems(stop) }} to fix
          </span>
          <span :class="$style.count">
            {{ stop.steps.length }} {{ stop.steps.length === 1 ? 'step' : 'steps' }}
          </span>
          <select
            :class="$style.input"
            :value="stopTarget(stop) ?? ''"
            data-tooltip="Base, warehouse, or both for every load and unload at this stop."
            data-tooltip-position="bottom"
            @click.stop
            @change="onStopTarget(stop, $event)">
            <option value="" disabled>{{ hasStoreStep(stop) ? 'mixed' : '--' }}</option>
            <option v-for="option in targetOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <PrunButton dark inline @click.stop="duplicateStop(index)">COPY</PrunButton>
          <PrunButton dark inline @click.stop="draft.stops.splice(index, 1)">×</PrunButton>
        </div>
        <div v-if="open.has(stop.key)" :class="$style.stopBody">
          <div :class="$style.flight">
            <label>
              Fuel %
              <input
                :class="[$style.input, $style.number]"
                :value="percentOf(stop.fuelUsage)"
                @change="setPercent(stop, 'fuelUsage', $event)" />
            </label>
            <label>
              Reactor %
              <input
                :class="[$style.input, $style.number]"
                :value="percentOf(stop.reactorUsage)"
                @change="setPercent(stop, 'reactorUsage', $event)" />
            </label>
            <label>
              <input v-model="stop.gateway" type="checkbox" />
              Gateways
            </label>
            <select v-model="stop.ftlPreference" :class="$style.input">
              <option value="LEAST_JUMPS">least jumps</option>
              <option value="SHORTEST_FTL">shortest FTL route</option>
            </select>
          </div>
          <table v-if="stop.steps.length > 0" :class="$style.table">
            <thead>
              <tr>
                <th />
                <th>Step</th>
                <th>Material</th>
                <th
                  ><span
                    data-tooltip="A number, c for capacity, or a for all carried."
                    data-tooltip-position="bottom"
                    >Min</span
                  ></th
                >
                <th
                  ><span
                    data-tooltip="A number, c for capacity, or a for all carried."
                    data-tooltip-position="bottom"
                    >Max</span
                  ></th
                >
                <th
                  ><span
                    data-tooltip="Units a load leaves at the location."
                    data-tooltip-position="bottom"
                    >Retain</span
                  ></th
                >
                <th>Store</th>
                <th />
              </tr>
            </thead>
            <tbody v-draggable="[stop.steps, grip.draggable]">
              <RouteEditStep
                v-for="(step, i) in stop.steps"
                :key="step.key"
                v-model="stop.steps[i]"
                :problem="stepProblem(step, isMaterial)"
                @copy="duplicateStep(stop, i)"
                @remove="stop.steps.splice(i, 1)" />
            </tbody>
          </table>
          <div :class="$style.adders">
            <span>Add</span>
            <PrunButton
              v-for="kind in stepKinds"
              :key="kind.value"
              dark
              inline
              @click="addStep(stop, kind.value)">
              {{ kind.label }}
            </PrunButton>
          </div>
        </div>
      </div>
    </div>
    <form v-if="draft" :class="$style.addStop" @submit.prevent="addStop">
      <input
        v-model="placeText"
        :class="[$style.input, $style.place]"
        :list="placeList"
        placeholder="Planet or exchange" />
      <datalist :id="placeList">
        <option v-for="place in places" :key="place.id" :value="place.id">{{ place.name }}</option>
      </datalist>
      <PrunButton dark :disabled="placeText.trim() === ''" @click="addStop">ADD STOP</PrunButton>
      <span v-if="placeError" :class="$style.problem">{{ placeError }}</span>
    </form>
  </div>
</template>

<style module>
.layout {
  display: flex;
  flex-direction: column;
}

.bar {
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

/* The game styles a select inside its form input classes. The wrappers keep that look
   without the form row's layout. */
.field {
  display: inline-block;
  width: auto;
  flex: none;
  margin: 0;
  padding: 0;
}

.summary {
  flex: 1 1 auto;
}

.changed {
  color: #f7a600;
}

.problem {
  color: rgb(217, 83, 79);
}

.note {
  margin: 4px 8px;
}

.changeList {
  max-height: 150px;
  overflow-y: auto;
}

/* A disabled button swallows hover, so let the tooltip wrapper receive it. */
.gate button:disabled {
  pointer-events: none;
}

.stop {
  border-bottom: 1px solid #2b485a;
}

.stopHeader {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 6px;
  cursor: pointer;
}

.stopHeader:hover {
  background-color: rgba(43, 72, 90, 0.5);
}

.stopGrip {
  cursor: move;
  opacity: 0.6;
}

.arrow {
  width: 1ch;
}

.stopName {
  flex: 1 1 auto;
}

.count {
  color: #999;
}

.stopBody {
  padding: 2px 6px 6px 20px;
}

.flight,
.adders,
.addStop {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
}

.addStop {
  padding: 6px;
}

.input {
  color: inherit;
  font-family: inherit;
  font-size: inherit;
  background-color: #222;
  border: none;
  border-bottom: 1px solid #8d6411;
}

.number {
  width: 4ch;
}

.place {
  width: 22ch;
}

.table {
  width: 100%;
  border-collapse: collapse;
}

.table th {
  text-align: left;
  padding: 2px 4px;
}
</style>
