<script setup lang="ts">
import GripCell from '@src/components/grip/GripCell.vue';
import PrunButton from '@src/components/PrunButton.vue';
import { limitText, parseLimitText, type DraftStep } from '@src/features/XIT/ROUTE/route-edit';
import { stepCommandLabel } from '@src/features/XIT/RTACT/route-spec';

const step = defineModel<DraftStep>({ required: true });

defineProps<{ problem?: string }>();

defineEmits<{ (e: 'copy'): void; (e: 'remove'): void }>();

function onTicker(event: Event) {
  const input = event.target as HTMLInputElement;
  if ('ticker' in step.value) {
    step.value.ticker = input.value.trim().toUpperCase();
    input.value = step.value.ticker;
  }
}

// Text that is neither a number nor a mode puts the old value back.
function onLimit(side: 'min' | 'max', event: Event) {
  const input = event.target as HTMLInputElement;
  if (!('min' in step.value)) {
    return;
  }
  const limit = parseLimitText(input.value, step.value.kind);
  if (limit !== undefined) {
    Object.assign(step.value, { [side]: limit });
  }
  input.value = limitText(step.value[side]);
}

function onRetain(event: Event) {
  const input = event.target as HTMLInputElement;
  if (step.value.kind !== 'load') {
    return;
  }
  const amount = Number(input.value);
  if (Number.isInteger(amount) && amount >= 0) {
    step.value.retain = amount;
  }
  input.value = String(step.value.retain ?? 0);
}

function onWait(event: Event) {
  const input = event.target as HTMLInputElement;
  if (step.value.kind !== 'wait') {
    return;
  }
  const amount = Number(input.value);
  if (Number.isInteger(amount) && amount > 0) {
    step.value.amount = amount;
  }
  input.value = String(step.value.amount);
}
</script>

<template>
  <tr :class="$style.row">
    <GripCell />
    <td>{{ stepCommandLabel(step) }}</td>
    <td>
      <input
        v-if="'ticker' in step"
        :class="[$style.input, $style.ticker]"
        :value="step.ticker"
        @change="onTicker" />
      <select v-else-if="'tank' in step" v-model="step.tank" :class="$style.input">
        <option value="STL">STL</option>
        <option value="FTL">FTL</option>
      </select>
      <template v-else-if="step.kind === 'wait'">
        <input :class="[$style.input, $style.ticker]" :value="step.amount" @change="onWait" />
        <select v-model="step.unit" :class="$style.input">
          <option value="seconds">seconds</option>
          <option value="minutes">minutes</option>
          <option value="hours">hours</option>
          <option value="days">days</option>
        </select>
      </template>
    </td>
    <td>
      <input
        v-if="'min' in step"
        :class="[$style.input, $style.amount]"
        :value="limitText(step.min)"
        @focus="($event.target as HTMLInputElement).select()"
        @change="onLimit('min', $event)" />
    </td>
    <td>
      <input
        v-if="'max' in step"
        :class="[$style.input, $style.amount]"
        :value="limitText(step.max)"
        @focus="($event.target as HTMLInputElement).select()"
        @change="onLimit('max', $event)" />
    </td>
    <td>
      <input
        v-if="step.kind === 'load'"
        :class="[$style.input, $style.amount]"
        :value="step.retain ?? 0"
        @focus="($event.target as HTMLInputElement).select()"
        @change="onRetain" />
    </td>
    <td>
      <select
        v-if="step.kind === 'load' || step.kind === 'unload' || step.kind === 'unload-all'"
        v-model="step.target"
        :class="$style.input">
        <option value="base">base</option>
        <option value="warehouse">warehouse</option>
        <option value="both">both</option>
      </select>
      <select v-else-if="step.kind === 'refuel'" v-model="step.source" :class="$style.input">
        <option value="local">local store</option>
        <option value="ship">ship store</option>
      </select>
    </td>
    <td :class="$style.buttons">
      <span v-if="problem" :class="$style.problem">{{ problem }}</span>
      <PrunButton dark inline @click="$emit('copy')">COPY</PrunButton>
      <PrunButton dark inline @click="$emit('remove')">×</PrunButton>
    </td>
  </tr>
</template>

<style module>
.row td {
  padding: 1px 4px;
  white-space: nowrap;
}

.input {
  color: inherit;
  font-family: inherit;
  font-size: inherit;
  background-color: #222;
  border: none;
  border-bottom: 1px solid #8d6411;
}

.ticker {
  width: 5ch;
}

.amount {
  width: 9ch;
}

.buttons {
  text-align: right;
}

.problem {
  margin-right: 6px;
  color: rgb(217, 83, 79);
}
</style>
