import { loadUserData } from '@src/infrastructure/storage/user-data-serializer';
import { initializeTileListener } from '@src/store/user-data-tiles';
import { trackBalanceHistory } from '@src/store/user-data-balance';

// Tile states and balance history describe the company, so a government context must not touch them.
export function initializeReadOnlyUserData() {
  loadUserData({ readOnly: true });
}

export function initializeUserData() {
  loadUserData();
  initializeTileListener();
  trackBalanceHistory();
}
