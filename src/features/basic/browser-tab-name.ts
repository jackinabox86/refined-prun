import { companyStore } from '@src/infrastructure/prun-api/data/company';
import {
  activeContextId,
  isCompanyContext,
} from '@src/infrastructure/prun-api/data/active-context';
import { screensStore } from '@src/infrastructure/prun-api/data/screens';
import { refAttributeValue, refTextContent } from '@src/utils/reactive-dom';
import { watchEffectWhileNodeAlive } from '@src/utils/watch';
import { reachableAlerts } from '@src/core/alerts';

const gameName = 'Prosperous Universe';

async function init() {
  const title = await $(document, 'title');
  const titleText = refTextContent(title);
  const governmentName = trackGovernmentName();
  const newTitleText = computed(() => {
    const notificationCount = reachableAlerts.value?.filter(x => !x.seen).length ?? 0;
    const count = notificationCount > 0 ? `(${notificationCount}) ` : '';
    // The context goes first here because a narrow tab shows only the start of the title.
    if (!isCompanyContext.value) {
      return ['GOV', governmentName.value, `- ${count}${gameName}`].filter(Boolean).join(' ');
    }
    const parts = [screensStore.current.value?.name, companyStore.value?.name, gameName];
    return count + parts.filter(Boolean).join(' - ');
  });
  watchEffect(() => {
    if (titleText.value !== newTitleText.value) {
      title.textContent = newTitleText.value;
    }
  });
}

// The game data has no name for a government, so this reads it from the context dropdown.
function trackGovernmentName() {
  const name = ref<string>();
  subscribe($$(document, C.ContextControls.name), link => {
    const href = refAttributeValue(link, 'href');
    const text = refTextContent(link);
    watchEffectWhileNodeAlive(link, () => {
      if (text.value && href.value === `#context=${activeContextId.value}`) {
        // The span holds only the planet, without the "Government @" part.
        name.value = _$(link, 'span')?.textContent ?? text.value;
      }
    });
  });
  return name;
}

features.add(import.meta.url, init, 'Renames browser tab based on the current screen and context.');
