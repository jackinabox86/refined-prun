import { refAttributeValue, refTextContent } from '@src/utils/reactive-dom';
import { watchEffectWhileNodeAlive } from '@src/utils/watch';

// Keyed by context id.
export const contextNames = shallowReactive(new Map<string, string>());

// The game data has no name for a government, so this reads it from the context
// dropdown. Its rows are in the page even while it is closed.
export function trackContextNames() {
  subscribe($$(document, C.ContextControls.name), link => {
    const href = refAttributeValue(link, 'href');
    const text = refTextContent(link);
    watchEffectWhileNodeAlive(link, () => {
      const contextId = href.value?.match(/context=([^&]*)/)?.[1];
      if (text.value && contextId) {
        // The span holds only the planet, without the "Government @" part.
        contextNames.set(contextId, _$(link, 'span')?.textContent ?? text.value);
      }
    });
  });
}

// Clicks the game's own row. Following its link alone changes the address, but
// the game stays in the old context.
export function switchContext(contextId: string) {
  _$$(document, C.ContextControls.name)
    .find(x => x.getAttribute('href') === `#context=${contextId}`)
    ?.click();
}
