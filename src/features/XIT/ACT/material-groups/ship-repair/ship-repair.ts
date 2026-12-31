import { act } from '@src/features/XIT/ACT/act-registry';
import Edit from '@src/features/XIT/ACT/material-groups/ship-repair/Edit.vue';
import Configure from '@src/features/XIT/ACT/material-groups/ship-repair/Configure.vue';
import { Config } from '@src/features/XIT/ACT/material-groups/ship-repair/config';
import {
  computeShipRepairBill,
  getSelectedShips,
  shipRepairStation,
} from '@src/features/XIT/ACT/material-groups/ship-repair/bill';

act.addMaterialGroup<Config>({
  type: 'Ship Repair',
  shortDescription: `Calculate repair materials for ships docked at ${shipRepairStation}`,
  description: () => `Repair ships docked at ${shipRepairStation}`,
  editComponent: Edit,
  configureComponent: Configure,
  needsConfigure: () => true,
  isValidConfig: (_, config) => getSelectedShips(config.ships).length > 0,
  generateMaterialBill: async ({ config, log }) => {
    const ships = getSelectedShips(config.ships);
    if (ships.length === 0) {
      log.error(`None of the selected ships need repairs at ${shipRepairStation}`);
      return undefined;
    }
    return computeShipRepairBill(ships);
  },
});
