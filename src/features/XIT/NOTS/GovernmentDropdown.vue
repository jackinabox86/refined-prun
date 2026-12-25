<script setup lang="ts">
import { governments } from '@src/features/XIT/NOTS/governments';
import { switchContext } from '@src/infrastructure/prun-ui/context-names';

const unseenCount = computed(() => sumBy(governments.value, x => x.unseenCount));
</script>

<template>
  <div :class="[C.fonts.fontRegular, C.type.typeRegular, $style.dropdown]">
    <div :class="[$style.title, { [$style.unseen]: unseenCount > 0 }]">
      Governments
      <span v-if="unseenCount > 0" :class="$style.count">({{ unseenCount }})</span>
    </div>
    <!-- The link lets a middle click or Ctrl+click open the context in a new browser tab. -->
    <div :class="$style.menu">
      <a
        v-for="government in governments"
        :key="government.id"
        :href="`#context=${government.id}`"
        :class="$style.link"
        @click.exact.prevent="switchContext(government.id)">
        {{ government.name }}
        <span v-if="government.unseenCount > 0" :class="$style.count"
          >({{ government.unseenCount }})</span
        >
      </a>
    </div>
  </div>
</template>

<style module>
.dropdown {
  position: relative;
  text-transform: uppercase;
  color: #999;

  &:hover .menu {
    display: block;
  }
}

.title {
  padding: 0 10px;
  line-height: 24px;
  cursor: default;
}

/* The game's text font has no bold, so this uses the font of its buttons. */
.unseen {
  font-family: Arial, sans-serif;
  font-weight: bold;
  color: #ddd;
}

.menu {
  display: none;
  position: absolute;
  bottom: 100%;
  left: 0;
  width: max-content;
  background-color: #222222;
  box-shadow: 0 0 5px rgba(0, 0, 0, 0.8);
}

.link {
  display: block;
  padding: 0 10px;
  margin-bottom: 1px;
  line-height: 19px;
  color: #999;
  text-decoration: none;
  background-color: #262626;

  &:hover {
    color: #ddd;
    background-color: #333;
  }
}

.count {
  color: #f7a600;
}
</style>
