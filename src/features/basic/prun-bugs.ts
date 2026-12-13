import { prunCssStylesheets } from '@src/infrastructure/prun-ui/prun-css';
import $style from './prun-bugs.module.css';
import { clickElement } from '@src/util';
import { stopLoadingLightTimers } from './loading-light-timers';

function removeMobileCssRules() {
  for (const style of prunCssStylesheets) {
    const styleSheet = style.sheet!;
    const rules = styleSheet.cssRules;
    try {
      for (let j = rules.length - 1; j >= 0; j--) {
        const rule = rules[j];
        if (rule instanceof CSSMediaRule && rule.media.mediaText.includes('screen')) {
          styleSheet.deleteRule(j);
        }
      }
    } catch (e) {
      console.log(`Could not modify stylesheet: ${styleSheet.href}, Error: ${e}`);
    }
  }
}

function disableInvalidPopidSliders(tile: PrunTile) {
  subscribe($$(tile.anchor, 'tr'), row => {
    subscribe($$(row, 'rc-slider'), async slider => {
      const sliderMarks = Array.from((await $(slider, 'rc-slider-mark')).children);
      const sliderMaxMark = sliderMarks[sliderMarks.length - 1];
      const sliderMax = parseFloat(sliderMaxMark.textContent);
      const sliderValueMark = sliderMarks.findLast(x =>
        x.classList.contains('rc-slider-mark-text-active'),
      );
      if (!sliderValueMark) {
        return;
      }
      const sliderValue = parseFloat(sliderValueMark.textContent);
      const reserveCell = row.children[3];
      if (reserveCell === undefined) {
        return;
      }
      const reserveBar = await $(reserveCell, 'progress');
      if (reserveBar.value - sliderValue + sliderMax > reserveBar.max) {
        // If the slider is filled, disabling it could lock it in an invalid position.
        // So, we first minimize the slider value by clicking the min mark.
        await clickElement(sliderMarks[0] as HTMLElement);
        slider.classList.add('rc-slider-disabled');
        slider.style.pointerEvents = 'none';
      }
    });
  });
}

function fixZOrder() {
  applyCssRule(
    [
      `.${C.ComExOrdersPanel.filter}`,
      `.${C.LocalMarket.filter}`,
      `.${C.ContractsListTable.filter}`,
    ],
    $style.filter,
  );
  applyCssRule(`.${C.ScrollView.track}`, $style.scrollTrack);
  // C.Frame.title inside the sidebar is the rotated "APEX alpha" label. It is
  // position:absolute, so it paints over the in-flow shortcut buttons when a
  // short window makes them overlap. Drop it behind those buttons.
  applyCssRule(`.${C.Frame.sidebar}`, $style.sidebar);
  applyCssRule(`.${C.Frame.sidebar} > .${C.Frame.title}`, $style.sidebarTitle);
}

// XIT toolbars reuse ComExOrdersPanel.filter as a flex row of toggles. Newer game CSS
// makes that class a subgrid row of a ComExOrdersPanel.filters grid. Outside one, every
// toggle becomes its own full-width row. Keep the old flex row for elements that are not
// in a filters grid, and leave the game's own COMEX rows alone. Older CSS has no filters
// class and is still flex, so there is nothing to do there.
function keepStandaloneFiltersFlex() {
  if (!('filters' in C.ComExOrdersPanel)) {
    return;
  }
  applyCssRule(
    `.${C.ComExOrdersPanel.filter}:not(.${C.ComExOrdersPanel.filters} > *)`,
    $style.standaloneFilter,
  );
}

function fixSliders() {
  applyCssRule('.rc-slider-dot', $style.rcSliderDotFixes);
  applyCssRule('.rc-slider-handle', $style.rcSliderHandleFixes);
  applyCssRule('.rc-slider-step', $style.rcSliderStepFixes);
}

function preventDragSelection() {
  const noSelectClass = 'rp-no-select-drag';
  applyCssRule(`.${noSelectClass} *`, $style.noSelect);

  const queueReset = () => {
    if (!document.body.classList.contains(noSelectClass)) {
      return;
    }
    requestAnimationFrame(() => {
      document.getSelection()?.removeAllRanges();
      document.body.classList.remove(noSelectClass);
    });
  };

  window.addEventListener('dragstart', e => {
    const target = e.target as Element;
    if (target.closest('[draggable="true"]') === null) {
      return;
    }
    document.body.classList.add(noSelectClass);
  });

  window.addEventListener('dragend', queueReset);
  window.addEventListener('blur', queueReset);
}

function fixLoadingLightLeak() {
  // Without the class there is no way to tell when the loading screen is open.
  if (!('container' in C.LoadingState)) {
    return;
  }
  const loadingScreens = document.getElementsByClassName(C.LoadingState.container);
  stopLoadingLightTimers(window, () => loadingScreens.length > 0);
}

function init() {
  fixLoadingLightLeak();
  removeMobileCssRules();
  fixZOrder();
  keepStandaloneFiltersFlex();
  fixSliders();
  preventDragSelection();

  // Prevents top-right user info from shrinking.
  applyCssRule(`.${C.Head.container}`, $style.head);

  // Item sub-labels are missing word-break.
  applyCssRule(`.${C.ColoredIcon.subLabel}`, $style.subLabel);

  // Removes GridItemView background color.
  applyCssRule(`.${C.GridItemView.container}`, $style.gridItem);
  // Prevent layout shifts when items become selected by making the border consistent width.
  applyCssRule(`.${C.GridItemView.selected}`, $style.gridItemSelected);

  // Adds text centering to GridItemView name.
  applyCssRule(`.${C.GridItemView.name}`, $style.gridItemName);

  // The overlay stops materials from being clickable.
  applyCssRule(['PROD', 'PRODQ'], `.${C.OrderTile.overlay}`, $style.disablePointerEvents);

  // Prevent PROD buffer vertical scroll bar gutter from being always visible.
  applyCssRule('PROD', `.${C.SiteProductionLines.container}`, $style.containerScrollbarGutter);

  // Fixes the dot / arrow in system info being left skewed
  applyCssRule(
    'SYSI',
    `.${C.EnvironmentTable.gridContainer} .${C.ColoredValue.positive}`,
    $style.centerText,
  );
  applyCssRule(
    'SYSI',
    `.${C.EnvironmentTable.gridContainer} .${C.ColoredValue.negative}`,
    $style.centerText,
  );

  // Fix the tooltip arrow position.
  applyCssRule('[data-tooltip-position="bottom"]', $style.tooltipBottom);
  applyCssRule('[data-tooltip-position="right"]', $style.tooltipRight);

  tiles.observe('POPID', disableInvalidPopidSliders);
}

features.add(import.meta.url, init, 'Fixes PrUn bugs.');
