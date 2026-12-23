import { context } from '@src/infrastructure/prun-api/data/screens';
import { companyContextId } from '@src/infrastructure/prun-api/data/user-data';

// The URL has no context id until the player switches context, and the game opens as the company.
// An empty id counts as none.
// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
export const activeContextId = computed(() => context.value || companyContextId.value);

// Also true before USER_DATA arrives, when the company's id is not known yet.
export const isCompanyContext = computed(
  () => !companyContextId.value || activeContextId.value === companyContextId.value,
);
