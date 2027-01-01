import { RT_ACT_PANE_WIDTH } from '@src/features/XIT/RTACT/rt-stage-layout';
import { stagedRtRoute } from '@src/features/XIT/RTACT/staged';
import { UI_TILES_CHANGE_COMMAND } from '@src/infrastructure/prun-api/client-messages';
import { dispatchClientPrunMessage } from '@src/infrastructure/prun-api/prun-api-listener';
import { setBufferSize, showBuffer } from '@src/infrastructure/prun-ui/buffers';

// Stages a package and turns this tile into XIT RTEXEC, which runs it.
export function openRtExec(tile: PrunTile, pkg: UserData.ActionPackageData) {
  stagedRtRoute.value = { pkg };
  if (!dispatchClientPrunMessage(UI_TILES_CHANGE_COMMAND(tile.id, null))) {
    showBuffer('XIT RTEXEC');
    return;
  }
  // RTEXEC takes over this window, and the runner's split adds a pane to its width.
  // Start from the log pane's width instead of the much wider table, and keep this window's
  // height: the RT stage grows it only once the RT tile is in.
  if (tile.container.classList.contains(C.Window.body)) {
    const height = parseInt(tile.container.style.height, 10);
    setBufferSize(
      tile.id,
      RT_ACT_PANE_WIDTH,
      Number.isNaN(height) ? tile.container.offsetHeight : height,
    );
  }
  dispatchClientPrunMessage(UI_TILES_CHANGE_COMMAND(tile.id, 'XIT RTEXEC'));
}
