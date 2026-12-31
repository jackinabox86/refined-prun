import {
  shipRepairExchange,
  shipRepairStation,
} from '@src/features/XIT/ACT/material-groups/ship-repair/bill';

export const shipRepairPackage: UserData.ActionPackageData = {
  global: { name: `Ship Repair: ${shipRepairStation}` },
  groups: [{ type: 'Ship Repair', name: 'Ships' }],
  actions: [
    {
      type: 'CX Buy',
      name: 'CX Buy',
      group: 'Ships',
      exchange: shipRepairExchange,
      useCXInv: true,
    },
    { type: 'Ship Repair', name: 'Repair', group: 'Ships' },
  ],
};
