import { act } from '@src/features/XIT/ACT/act-registry';
import { shipsStore } from '@src/infrastructure/prun-api/data/ships';
import { AssertFn } from '@src/features/XIT/ACT/shared-types';
import { findButton, pollUntil } from '@src/features/XIT/ACT/action-steps/cont-utils';
import { hasRepairMaterials } from '@src/features/XIT/ACT/actions/ship-repair/repairable-ships';
import { percent1 } from '@src/utils/format';
import { clickElement } from '@src/util';

interface Data {
  shipId: string;
}

function getShipLabel(ship: PrunApi.Ship | undefined) {
  return ship?.name ?? ship?.registration ?? 'unknown ship';
}

export const SHP_REPAIR = act.addActionStep<Data>({
  type: 'SHP_REPAIR',
  description: data => {
    const ship = shipsStore.getById(data.shipId);
    const condition = ship === undefined ? '' : ` (${percent1(ship.condition)})`;
    return `Repair ${getShipLabel(ship)}${condition}`;
  },
  execute: async ctx => {
    const { data, log, setStatus, requestTile, waitAct, waitActionFeedback, complete, skip } = ctx;
    const assert: AssertFn = ctx.assert;

    const ship = shipsStore.getById(data.shipId);
    assert(ship, 'Ship not found');
    const label = getShipLabel(ship);

    // A skipped or short buy leaves the later ships without materials.
    if (!hasRepairMaterials(ship)) {
      log.warning(`${label} was not repaired (missing materials)`);
      skip();
      return;
    }

    const tile = await requestTile(`SHP ${ship.registration}`);
    if (!tile) {
      return;
    }

    setStatus('Setting up SHP buffer...');
    const findRepairButton = () => {
      const button = findButton(tile.anchor, L.Ship.action.repair());
      return button?.classList.contains(C.Button.disabled) ? undefined : button;
    };
    if ((await pollUntil(findRepairButton, 5000)) === undefined) {
      log.warning(`${label} was not repaired (the game does not offer the repair)`);
      skip();
      return;
    }

    // The condition in the description changes with the repair, so keep the old one for the log.
    ctx.cacheDescription();
    await waitAct();

    // The button may have changed while the step waited for the player.
    const button = findRepairButton();
    assert(button, `The repair of ${label} is no longer available`);
    const repairedBefore = ship.lastRepair?.timestamp;
    await clickElement(button);
    await waitActionFeedback(tile);

    // The next ship checks the same stock. The repair has already succeeded here, so a
    // missing update must not hold the run.
    setStatus('Waiting for ship update...');
    await pollUntil(
      () => shipsStore.getById(data.shipId)?.lastRepair?.timestamp !== repairedBefore,
      5000,
    );
    complete();
  },
});
