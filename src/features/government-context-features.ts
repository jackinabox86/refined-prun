/**
 * The only features that start in a government context. The game sends no company data there, and
 * the contracts, balances and screens it does send belong to the government.
 *
 * A feature may be listed when it needs nothing beyond the page itself, the alerts and the
 * material list, and saves nothing to user data.
 */
export const governmentContextFeatures: ReadonlySet<string> = new Set([
  // Alerts.
  'favicon-notification-badge',
  'government-context-notification-count',
  'nots-clean-notifications',
  'nots-material-ticker',
  'nots-notification-type-label',
  'other-context-notification-count',

  // Item look.
  'better-item-colors',
  'bigger-item-count-font',
  'funny-materials',
  'item-icons',
  'item-ticker-shadow',

  // Page, tiles and forms.
  'always-visible-tile-controls',
  'browser-tab-name',
  'context-controls-no-hover',
  'focus-buffers-on-click',
  'hide-form-errors',
  'hide-inactive-close-button',
  'macos-antialiased-font',
  'prun-bugs',
  'table-rows-alternating-colors',
  'tile-controls-background',
  'unclipped-tooltips',

  // Chat.
  'align-chat-delete-button',
  'chat-images',
  'prevent-delete-button-misclicks',

  // Commands about planets, materials, markets and other companies.
  'adm-neutral-withdraw-button',
  'bui-sort-recipes',
  'co-base-count',
  'cogcpex-clean-labels',
  'cx-search-bar',
  'lm-hide-rating',
  'mat-clean-info',
  'search-auto-focus',
  'sysi-blue-negative-value',
]);
