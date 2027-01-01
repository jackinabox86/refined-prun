import '@src/features/XIT/ACT/actions/cx-buy/cx-buy';

import { act } from '@src/features/XIT/ACT/act-registry';
import Edit from '@src/features/XIT/ACT/actions/ship-repair/Edit.vue';
import Configure from '@src/features/XIT/ACT/actions/ship-repair/Configure.vue';
import { Config } from '@src/features/XIT/ACT/actions/ship-repair/config';
import { SHP_REPAIR } from '@src/features/XIT/ACT/action-steps/SHP_REPAIR';
import { AssertFn } from '@src/features/XIT/ACT/shared-types';
import {
  computeShipRepairBill,
  getShipRows,
  shipRepairExchanges,
} from '@src/features/XIT/ACT/actions/ship-repair/repairable-ships';

act.addAction<Config>({
  type: 'Ship Repair',
  shortDescription: 'Buy repair materials and repair ships docked at exchanges',
  description: () => 'Repair ships docked at exchanges',
  editComponent: Edit,
  configureComponent: Configure,
  configureTitle: 'Select ships for repair',
  // There is no isValidConfig on the ship picks: the run repairs those ships, so a check on
  // them would turn invalid mid-run and bring the configuration back over the log.
  needsConfigure: () => getShipRows().length > 0,
  generateSteps: async ctx => {
    const assert: AssertFn = ctx.assert;
    const picked = getShipRows().filter(
      x => x.station !== undefined && ctx.config.ships?.includes(x.ship.id),
    );
    assert(picked.length > 0, 'No ships to repair are selected');

    // The player picks by condition, but the run finishes one exchange before the next.
    for (const { station, exchange } of shipRepairExchanges) {
      const ships = picked.filter(x => x.station === station).map(x => x.ship);
      if (ships.length === 0) {
        continue;
      }
      // The buy is a regular CX Buy, so its settings, warnings and route stock holds apply.
      await act.getActionInfo('CX Buy')!.generateSteps({
        ...ctx,
        data: { type: 'CX Buy', group: `${station} repairs`, exchange, useCXInv: true },
        config: {},
        getMaterialGroup: async () => computeShipRepairBill(ships),
        getMaterialGroupPrices: () => undefined,
      });
      for (const ship of ships) {
        ctx.emitStep(SHP_REPAIR({ shipId: ship.id }));
      }
    }
  },
});
