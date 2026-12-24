<script setup lang="ts">
import { userData } from '@src/store/user-data';
import SectionHeader from '@src/components/SectionHeader.vue';
import { releasedChangelog, markChangelogSeen, splitCodeSpans } from './changelog-data';

// Snapshot before markChangelogSeen overwrites it, so this open can still tell which
// releases are new relative to the last time the user looked.
const previouslySeenIndex = releasedChangelog.findIndex(
  release => release.version === userData.lastSeenChangelogVersion,
);

function isNew(index: number) {
  return previouslySeenIndex !== -1 && index < previouslySeenIndex;
}

void markChangelogSeen();
</script>

<template>
  <div :class="$style.container">
    <div
      v-for="(release, index) in releasedChangelog"
      :key="release.version"
      :class="$style.release">
      <SectionHeader>
        {{ release.version }}
        <span v-if="isNew(index)" :class="$style.newTag">NEW</span>
      </SectionHeader>
      <div v-for="section in release.sections" :key="section.category" :class="$style.section">
        <div :class="$style.category">{{ section.category }}</div>
        <ul :class="$style.items">
          <li v-for="item in section.items" :key="item" :class="$style.item">
            <span
              v-for="(part, partIndex) in splitCodeSpans(item)"
              :key="partIndex"
              :class="part.code ? $style.code : undefined"
              >{{ part.text }}</span
            >
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style module>
.container {
  padding: 4px;
}

.release {
  margin-bottom: 20px;
}

.newTag {
  margin-left: 6px;
  color: rgb(140, 210, 140);
  font-size: 10px;
}

.section {
  margin: 10px 4px 0;
}

.category {
  color: rgb(247, 166, 0);
  font-weight: bold;
}

.items {
  margin: 4px 0 0;
  padding-left: 16px;
  list-style: disc;
}

.item {
  margin-bottom: 6px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.code {
  color: rgb(255, 255, 255);
  font-weight: bold;
}
</style>
