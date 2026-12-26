<script setup lang="ts">
import PrunLink from '@src/components/PrunLink.vue';
import PrunButton from '@src/components/PrunButton.vue';
import InvBar from '@src/features/XIT/BS/InvBar.vue';
import MaterialList from '@src/features/XIT/BURN/MaterialList.vue';
import { burnCellBufferCommand, toggleExpandedBurn } from '@src/features/XIT/BS/burn-cell-click';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { getInboundShips, getPlanetBurn } from '@src/core/burn';
import { burnDaysClass, countDays } from '@src/features/XIT/BURN/utils';
import { formatBsBurnDays } from '@src/features/XIT/BS/format-bs-burn-days';
import {
  EN_ROUTE_BLUE,
  EN_ROUTE_BLUE_BG,
  EN_ROUTE_ROCKET,
  isOnAutomatedRoute,
} from '@src/features/XIT/ROUTE/automated-route-bases';
import { useTileState } from '@src/store/user-data-tiles';
import { getPickupAlarm, getStorageAlarmLevel } from '@src/core/storage-analysis';
import { fixed1 } from '@src/utils/format';
import { getPlanetProduction } from '@src/core/production';
import { warehousesStore } from '@src/infrastructure/prun-api/data/warehouses';
import { storagesStore } from '@src/infrastructure/prun-api/data/storage';
import { userData } from '@src/store/user-data';
import { presentRepairCell, repairCellClass } from '@src/features/XIT/REP/present-repair-cell';
import { getPlanetRepairAge } from '@src/features/XIT/REP/entries';
import { timestampEachMinute } from '@src/utils/dayjs';
import fa from '@src/utils/font-awesome.module.css';
import { store as planetContextMenu } from '../planet-context-menu';

const {
  siteId,
  naturalId,
  planetName,
  storeId,
  showCmds,
  showBurn,
  showProd,
  showRepair,
  showInv,
  showWar,
} = defineProps<{
  siteId: string;
  naturalId: string;
  planetName: string;
  storeId: string;
  showCmds: boolean;
  showBurn: boolean;
  showProd: boolean;
  showRepair: boolean;
  showInv: boolean;
  showWar: boolean;
}>();

const burn = computed(() => getPlanetBurn(siteId));
const days = computed(() => (burn.value ? countDays(burn.value.burn) : undefined));
const expandedBurns = useTileState('expandedBurns', [] as string[]);
const isBurnExpanded = computed(() => expandedBurns.value.includes(naturalId));
const columnCount = computed(
  () =>
    1 +
    Number(showCmds) +
    Number(showBurn) +
    Number(showProd) +
    Number(showRepair) +
    Number(showInv) +
    Number(showWar),
);

function onBurnDaysClick(e: MouseEvent) {
  const command = burnCellBufferCommand(e, naturalId);
  if (command !== undefined) {
    e.preventDefault();
    showBuffer(command);
    return;
  }
  expandedBurns.value = toggleExpandedBurn(expandedBurns.value, naturalId);
}

const enRoute = computed(() => isOnAutomatedRoute(naturalId));
// A ship in flight here swaps the days number for a rocket; the number moves
// to the tooltip. The background keeps its days colour.
const hasInboundShips = computed(() => getInboundShips(naturalId).length > 0);

const burnBgClass = computed(() => {
  if (enRoute.value) {
    return undefined;
  }
  return days.value === undefined ? {} : burnDaysClass(days.value);
});

const burnBgStyle = computed(() =>
  enRoute.value ? { backgroundColor: EN_ROUTE_BLUE_BG } : undefined,
);

const daysText = computed(() => {
  if (days.value === undefined) {
    return undefined;
  }
  return formatBsBurnDays(days.value, userData.settings.burn.decimalDays === true);
});

const production = computed(() => getPlanetProduction(siteId));
const prodTotals = computed(() => {
  const prod = production.value;
  if (!prod || prod.production.length === 0) {
    return undefined;
  }
  return {
    orders: sumBy(prod.production, x => x.orders.length),
    capacity: sumBy(prod.production, x => x.capacity),
  };
});
const prodBgClass = computed(() => {
  const totals = prodTotals.value;
  if (!totals) {
    return {};
  }
  return {
    [C.Workforces.daysMissing]: totals.orders < totals.capacity,
    [C.Workforces.daysSupplied]: totals.orders >= totals.capacity,
  };
});

const prodText = computed(() => {
  const totals = prodTotals.value;
  if (!totals) {
    return undefined;
  }
  return totals.orders >= totals.capacity ? '✓' : '∅';
});

const repairAge = computed(() => getPlanetRepairAge(siteId, timestampEachMinute.value));

const repairCell = computed(() => {
  const age = repairAge.value;
  if (age === undefined) {
    return undefined;
  }
  return presentRepairCell(age, naturalId);
});

const storageAlarm = computed(() => getStorageAlarmLevel(siteId));
const fillDaysText = computed(() =>
  storageAlarm.value?.days !== undefined ? fixed1(storageAlarm.value.days) : undefined,
);
// The yellow alarm carries its own badge, which owns the tooltip. Only the
// red alarm, which has no badge, puts the reason on the bar itself.
const barAlarmReason = computed(() =>
  storageAlarm.value?.level === 'red' ? storageAlarm.value.reason : undefined,
);

const pickupAlarm = computed(() => getPickupAlarm(siteId));

const warehouse = computed(() => warehousesStore.getByEntityNaturalId(naturalId));
const warehouseStore = computed(() =>
  storagesStore
    .getByAddressableId(warehouse.value?.warehouseId)
    ?.find(x => x.type === 'WAREHOUSE_STORE'),
);

const cmdsExpanded = ref(false);

function onCmdsClick() {
  cmdsExpanded.value = !cmdsExpanded.value;
}

function onCmdsButtonClick(command: string) {
  cmdsExpanded.value = false;
  showBuffer(command);
}
</script>

<template>
  <tr :class="$style.row">
    <td
      :class="$style.planetCell"
      @contextmenu.prevent="planetContextMenu.showMenu($event, naturalId)">
      <PrunLink inline :command="`BS ${naturalId}`" :class="$style.planetLink">{{
        planetName
      }}</PrunLink>
    </td>
    <td
      v-if="showCmds"
      :class="[$style.cmdCell, cmdsExpanded && $style.cmdsOpen]"
      @click="onCmdsClick">
      <PrunButton dark inline>CMDS&#x25B6;</PrunButton>
      <div :class="$style.expandedButtons" @click.stop>
        <PrunButton dark inline @click="onCmdsButtonClick(`BBL ${siteId}`)">BUILDINGS</PrunButton>
        <PrunButton dark inline @click="onCmdsButtonClick(`BBC ${naturalId}`)"
          >CONSTRUCT</PrunButton
        >
        <PrunButton dark inline @click="onCmdsButtonClick(`WF ${siteId}`)">WORKFORCE</PrunButton>
        <PrunButton dark inline @click="onCmdsButtonClick(`EXP ${siteId}`)">EXPERTS</PrunButton>
        <PrunButton dark inline @click="onCmdsButtonClick(`BRA ${naturalId}`)">BRA</PrunButton>
        <PrunButton dark inline @click="onCmdsButtonClick('HQ')">HQ</PrunButton>
      </div>
    </td>
    <td v-if="showBurn" :class="$style.statusCell">
      <div :class="[$style.statusContent, burnBgClass]" :style="burnBgStyle">
        <span
          v-if="enRoute"
          :class="[fa.solid, $style.statusNum]"
          :style="{ color: EN_ROUTE_BLUE }"
          @click="onBurnDaysClick"
          >{{ EN_ROUTE_ROCKET }}</span
        >
        <span
          v-else-if="hasInboundShips"
          :class="[fa.solid, $style.statusNum]"
          :data-tooltip="`${daysText ?? '-'} days. Ship inbound.`"
          data-tooltip-position="top"
          @click="onBurnDaysClick"
          >{{ EN_ROUTE_ROCKET }}</span
        >
        <span v-else :class="$style.statusNum" @click="onBurnDaysClick">{{ daysText ?? '-' }}</span>
        <PrunButton dark inline @click="showBuffer(`XIT BURNACT ${naturalId}`)">RES</PrunButton>
      </div>
    </td>
    <td v-if="showProd" :class="$style.statusCell">
      <div :class="[$style.statusContent, prodBgClass]">
        <span :class="$style.statusNum" @click="showBuffer(`XIT PROD ${naturalId}`)">{{
          prodText ?? '-'
        }}</span>
        <PrunButton dark inline @click="showBuffer(`XIT PROD ${naturalId}`)">PROD</PrunButton>
      </div>
    </td>
    <td v-if="showRepair" :class="$style.statusCell">
      <div :class="[$style.statusContent, repairCellClass(repairCell)]">
        <span :class="$style.statusNum" @click="showBuffer(`XIT REP ${naturalId}`)">{{
          repairCell?.text ?? '-'
        }}</span>
        <PrunButton dark inline @click="showBuffer(`XIT REPAIRACT ${naturalId}`)">REP</PrunButton>
      </div>
    </td>
    <td v-if="showInv" :class="$style.invCell">
      <div :class="$style.invCellContent">
        <InvBar
          :store-id="storeId"
          :natural-id="naturalId"
          :on-click-cmd="`INV ${storeId.substring(0, 8)}`"
          :alarm-level="storageAlarm?.level"
          :alarm-reason="barAlarmReason" />
        <div
          v-if="storageAlarm?.level === 'yellow'"
          :class="[C.ProgressBar.progress, $style.fillWarningBox, C.Workforces.daysWarning]"
          :data-tooltip="storageAlarm.reason"
          data-tooltip-position="top">
          <span :class="$style.statusNum">{{ fillDaysText }}</span>
        </div>
        <div
          v-if="pickupAlarm"
          :class="[C.ProgressBar.progress, $style.pickupBox, C.Workforces.daysSupplied]"
          :data-tooltip="pickupAlarm.reason"
          data-tooltip-position="top">
          <span :class="fa.solid">{{ EN_ROUTE_ROCKET }}</span>
        </div>
      </div>
    </td>
    <td v-if="showWar" :class="$style.invCell">
      <InvBar
        v-if="warehouseStore"
        :store-id="warehouseStore.id"
        :on-click-cmd="`INV ${warehouseStore.id.substring(0, 8)}`" />
    </td>
  </tr>
  <tr v-if="showBurn && isBurnExpanded && burn" :class="$style.burnExpandRow">
    <td :colspan="columnCount" :class="$style.burnExpandCell">
      <table :class="$style.burnExpandTable">
        <thead>
          <tr>
            <th />
            <th>Inv</th>
            <th>Burn</th>
            <th>Need</th>
            <th>Days</th>
            <th>CMD</th>
          </tr>
        </thead>
        <tbody>
          <MaterialList :burn="burn" />
        </tbody>
      </table>
    </td>
  </tr>
</template>

<style module>
.planetCell {
  max-width: 30ch;
  font-weight: bold;
  font-size: 12px;
}

.planetLink {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: inherit;
}

.cmdCell {
  position: relative;
  overflow: visible;
  white-space: nowrap;
  width: 0;
}

.expandedButtons {
  display: none;
  position: absolute;
  left: 100%;
  top: 50%;
  transform: translateY(-50%);
  z-index: 10;
  flex-direction: row;
  align-items: center;
  gap: 0.25rem;
  padding: 0 4px;
  white-space: nowrap;
}

.cmdsOpen .expandedButtons {
  display: flex;
}

.row:has(.cmdsOpen) .statusCell > *,
.row:has(.cmdsOpen) .invCell > * {
  visibility: hidden;
}

/* Hold the game's `tr:hover td` highlight while the menu is open, so the
   expanded buttons keep their gray backing after the pointer leaves the row.
   Two class selectors beat the game's rule. */
.row:has(.cmdsOpen) > td {
  background-color: rgba(255, 255, 255, 0.15);
}

.row {
  border-bottom: 1px solid #2b485a;
}

.statusCell {
  width: 0;
  white-space: nowrap;
  padding: 2px;
  text-align: center;
}

.statusContent {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
  vertical-align: middle;
  padding: 2px 4px;
}

.statusNum {
  min-width: 3ch;
  text-align: center;
}

.invCell {
  min-width: 60px;
  padding: 2px;
}

.invCellContent {
  display: flex;
  align-items: center;
  gap: 2px;
}

.fillWarningBox {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  height: 13px;
  padding: 0 1px;
}

/* padding: 0 cancels the game's [data-tooltip] rule (`padding: 0 4px 0`), which
   would otherwise widen the box beyond the glyph it centres. */
.pickupBox {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 13px;
  padding: 0;
  margin: 0;
  font-size: 10px;
  line-height: 1;
}

/* The game highlights a hovered row with a `tr:hover td` rule that uses a
   *descendant* combinator, so hovering one line of the nested material table
   matches every `td` inside this wrapper row and the whole expanded block lights
   up instead of the single row under the pointer (JAC-63). Pin the block to the
   resting cell background so that leak paints nothing, then put the highlight
   back on just the nested row the pointer is over. Two class selectors beat the
   game's rule, which has one pseudo-class and only type selectors besides. */
.burnExpandRow .burnExpandCell,
.burnExpandRow .burnExpandTable td {
  background-color: #23282b;
}

.burnExpandRow .burnExpandTable tbody tr:hover td {
  background-color: rgba(255, 255, 255, 0.15);
}

.burnExpandCell {
  padding: 0 4px 4px 24px;
}

.burnExpandTable {
  border-collapse: collapse;
}
</style>
