<script setup lang="ts">
import PrunButton from '@src/components/PrunButton.vue';
import SectionHeader from '@src/components/SectionHeader.vue';
import {
  describeDepartures,
  formatAmount,
  type RestockDepartures,
  type RestockMaterialLog,
} from '@src/features/XIT/ROUTE/restock-log';
import { keptRestockSnapshot, takeRestockSnapshot } from '@src/features/XIT/ROUTE/restock-snapshot';
import { useXitParameters } from '@src/hooks/use-xit-parameters';
import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { userData } from '@src/store/user-data';
import { ddmm, displaytimeBetween, fixed0, fixed02, hhmm } from '@src/utils/format';

// The restock window passes the id of its own bill, after the exchange if it has one.
const parameters = useXitParameters();
const snapshotId = parameters.find(x => /^\d+$/.test(x));
const exchange = parameters.find(x => x !== snapshotId)?.toUpperCase();

const kept = keptRestockSnapshot(snapshotId);
const snapshot = shallowRef(kept ?? takeRestockSnapshot(Date.now(), exchange));
const fromWindow = computed(() => kept !== undefined && snapshot.value === kept);

const expanded = ref<string[]>([]);

function refresh() {
  snapshot.value = takeRestockSnapshot(Date.now(), exchange);
}

function toggle(key: string) {
  expanded.value = expanded.value.includes(key)
    ? expanded.value.filter(x => x !== key)
    : [...expanded.value, key];
}

function dateTime(time: number) {
  return `${ddmm(time)} ${hhmm(time)}`;
}

function whenText(group: RestockDepartures) {
  const first = group.times[0]!;
  const last = group.times.at(-1)!;
  if (group.times.length === 1) {
    return `Departure ${dateTime(first)}`;
  }
  const spacing = displaytimeBetween(0, (last - first) / (group.times.length - 1));
  return (
    `${group.times.length} departures, ${dateTime(first)} to ${dateTime(last)}, ` +
    `one every ${spacing}`
  );
}

function groupTotal(group: RestockDepartures) {
  const total = formatAmount(group.each * group.times.length);
  return group.times.length === 1
    ? total
    : `${group.times.length} × ${formatAmount(group.each)} = ${total}`;
}

function signed(amount: number) {
  if (amount === 0) {
    return '0';
  }
  return amount < 0 ? `−${formatAmount(-amount)}` : `+${formatAmount(amount)}`;
}

// The CX Buy drops these after it takes out the stock.
function isNoBuy(ticker: string) {
  return userData.settings.noBuyAll || userData.settings.noBuy.includes(ticker);
}

function buyText(material: RestockMaterialLog) {
  return isNoBuy(material.ticker) ? '0' : fixed0(material.buy);
}
</script>

<template>
  <div>
    <div :class="[C.ComExOrdersPanel.filter, $style.bar]">
      <span>
        Bill as of {{ dateTime(snapshot.time) }}{{ fromWindow ? ', from the restock window' : '' }}
      </span>
      <PrunButton primary @click="refresh">REFRESH</PrunButton>
    </div>
    <p :class="$style.note">
      The bill holds every route departure expected in the next {{ fixed02(snapshot.days) }} days
      (Resupply in
      <span :class="C.Link.link" @click="showBuffer('XIT SET ROUTE')">XIT SET ROUTE</span>). To buy
      is the bill less the stock in that exchange's warehouse. Too few sell orders can still cut a
      buy short. Click a material to see how its amount was reached.
    </p>
    <p v-if="snapshotId !== undefined && kept === undefined" :class="$style.note">
      The restock window's own bill is no longer kept, so this one was worked out again.
    </p>
    <p v-if="snapshot.origins.length === 0" :class="$style.note">
      No saved route starts at {{ exchange ?? 'an exchange' }}.
    </p>
    <template v-for="origin in snapshot.origins" :key="origin.exchange">
      <SectionHeader>{{ origin.exchange }}</SectionHeader>
      <p v-if="origin.log.length === 0" :class="$style.note">Nothing is on the bill.</p>
      <table v-else :class="$style.table">
        <thead>
          <tr>
            <th>Material</th>
            <th :class="$style.number">On the bill</th>
            <th :class="$style.number">In stock</th>
            <th :class="$style.number">To buy</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="material in origin.log" :key="material.ticker">
            <tr :class="$style.material" @click="toggle(`${origin.exchange}.${material.ticker}`)">
              <td>
                <span :class="$style.plus">{{
                  expanded.includes(`${origin.exchange}.${material.ticker}`) ? '-' : '+'
                }}</span>
                {{ material.ticker }}
              </td>
              <td :class="$style.number">{{ fixed0(material.need) }}</td>
              <td :class="$style.number">{{ fixed0(material.stock) }}</td>
              <td :class="$style.number">{{ buyText(material) }}</td>
            </tr>
            <tr v-if="expanded.includes(`${origin.exchange}.${material.ticker}`)">
              <td colspan="4" :class="$style.reasons">
                <div v-for="run in material.runs" :key="run.key" :class="$style.run">
                  <div :class="[$style.line, $style.runTitle]">
                    <span>{{ run.route }} ({{ run.ship ?? 'no ship' }})</span>
                    <span>{{ fixed0(run.total) }}</span>
                  </div>
                  <div v-for="group in run.departures" :key="group.times[0]" :class="$style.group">
                    <div :class="$style.line">
                      <span>{{ whenText(group) }}</span>
                      <span>{{ groupTotal(group) }}</span>
                    </div>
                    <div :class="$style.why">{{ describeDepartures(group) }}</div>
                    <div
                      v-for="(part, i) in group.parts"
                      :key="i"
                      :class="[$style.line, $style.part]">
                      <span>
                        {{ part.label }}
                        <span :class="$style.why">{{ part.detail }}</span>
                      </span>
                      <span>{{ signed(part.amount) }}</span>
                    </div>
                  </div>
                  <div v-if="run.rounding > 1e-6" :class="[$style.line, $style.group]">
                    <span>Rounded up to whole units</span>
                    <span>{{ signed(run.rounding) }}</span>
                  </div>
                </div>
                <div :class="[$style.line, $style.runTitle]">
                  <span>On the bill</span>
                  <span>{{ fixed0(material.need) }}</span>
                </div>
                <div :class="$style.line">
                  <span>
                    Already in the {{ origin.exchange }} warehouse
                    <span v-if="material.stock > material.need" :class="$style.why">
                      {{ fixed0(material.stock) }} held, more than the bill needs
                    </span>
                  </span>
                  <span>{{ signed(-Math.min(material.stock, material.need)) }}</span>
                </div>
                <div v-if="isNoBuy(material.ticker) && material.buy > 0" :class="$style.line">
                  <span>Skipped by XIT NOBUY</span>
                  <span>{{ signed(-material.buy) }}</span>
                </div>
                <div :class="[$style.line, $style.runTitle]">
                  <span>To buy</span>
                  <span>{{ buyText(material) }}</span>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <p v-for="route in origin.skipped" :key="route.id" :class="$style.note">
        {{ route.name }} is not on the bill: {{ route.reason }}.
      </p>
    </template>
  </div>
</template>

<style module>
.bar {
  align-items: center;
  justify-content: space-between;
}

.note {
  margin: 8px;
}

.table {
  width: 100%;
  border-collapse: collapse;
}

.number {
  text-align: right;
}

.material {
  cursor: pointer;
  font-weight: bold;
  border-bottom: 1px solid #2b485a;
}

.plus {
  display: inline-block;
  width: 16px;
  text-align: center;
}

.reasons {
  padding: 4px 8px 8px 24px;
  background-color: #23282b;
}

.run {
  margin-bottom: 8px;
}

.runTitle {
  font-weight: bold;
}

.line {
  display: flex;
  justify-content: space-between;
  column-gap: 16px;

  > span:last-child {
    white-space: nowrap;
  }
}

.group {
  margin: 2px 0 6px 8px;
}

.part {
  margin-left: 8px;
}

.why {
  color: #999;
}
</style>
