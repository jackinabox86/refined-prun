import $style from './government-context-notification-count.module.css';
import { unseenGovernmentAlertCounts } from '@src/core/alerts';
import { refAttributeValue } from '@src/utils/reactive-dom';
import { watchEffectWhileNodeAlive } from '@src/utils/watch';

function init() {
  // The game fills in the row text after the link appears, so an appended element would end up
  // before the text. A pseudo-element always stays last.
  applyCssRule(`.${C.ContextControls.name}[data-rp-unseen-count]`, $style.count);
  subscribe($$(document, C.ContextControls.name), link => {
    const href = refAttributeValue(link, 'href');
    watchEffectWhileNodeAlive(link, () => {
      const contextId = href.value?.match(/context=([^&]*)/)?.[1];
      const count = unseenGovernmentAlertCounts.value.get(contextId ?? '') ?? 0;
      if (count > 0) {
        link.dataset.rpUnseenCount = count.toString();
      } else {
        delete link.dataset.rpUnseenCount;
      }
    });
  });
}

features.add(
  import.meta.url,
  init,
  'Adds an unseen notification count to each government in the context dropdown.',
);
