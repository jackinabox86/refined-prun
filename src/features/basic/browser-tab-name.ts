import { companyStore } from '@src/infrastructure/prun-api/data/company';
import {
  activeContextId,
  isCompanyContext,
} from '@src/infrastructure/prun-api/data/active-context';
import { screensStore } from '@src/infrastructure/prun-api/data/screens';
import { contextNames } from '@src/infrastructure/prun-ui/context-names';
import { refTextContent } from '@src/utils/reactive-dom';
import { reachableAlerts } from '@src/core/alerts';

const gameName = 'Prosperous Universe';

async function init() {
  const title = await $(document, 'title');
  const titleText = refTextContent(title);
  const newTitleText = computed(() => {
    const notificationCount = reachableAlerts.value?.filter(x => !x.seen).length ?? 0;
    const count = notificationCount > 0 ? `(${notificationCount}) ` : '';
    // The context goes first here because a narrow tab shows only the start of the title.
    if (!isCompanyContext.value) {
      return ['GOV', contextNames.get(activeContextId.value ?? ''), `- ${count}${gameName}`]
        .filter(Boolean)
        .join(' ');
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

features.add(import.meta.url, init, 'Renames browser tab based on the current screen and context.');
