import { act } from '@src/features/XIT/ACT/act-registry';
import Edit from '@src/features/XIT/ACT/material-groups/ship-repair/Edit.vue';
import Configure from '@src/features/XIT/ACT/material-groups/ship-repair/Configure.vue';
import { Config } from '@src/features/XIT/ACT/material-groups/ship-repair/config';
import {
  computeShipRepairBill,
  getRepairableShips,
  getSelectedShips,
} from '@src/features/XIT/ACT/material-groups/ship-repair/bill';

act.addMaterialGroup<Config>({
  type: 'Ship Repair',
  shortDescription: 'Calculate repair materials for ships docked at an exchange',
  description: data => (data.planet ? `Repair ships docked at ${data.planet}` : '--'),
  editComponent: Edit,
  configureComponent: Configure,
  // There is no isValidConfig on the ship picks: the run repairs those ships, so a check on
  // them would turn invalid mid-run and bring the configuration back over the log.
  needsConfigure: data => getRepairableShips(data.planet).length > 0,
  generateMaterialBill: async ({ data, config }) =>
    computeShipRepairBill(getSelectedShips(data.planet, config.ships)),
});
