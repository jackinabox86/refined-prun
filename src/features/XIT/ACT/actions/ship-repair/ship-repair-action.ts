import { act } from '@src/features/XIT/ACT/act-registry';
import Edit from '@src/features/XIT/ACT/actions/ship-repair/Edit.vue';
import { SHP_REPAIR } from '@src/features/XIT/ACT/action-steps/SHP_REPAIR';
import { Config } from '@src/features/XIT/ACT/material-groups/ship-repair/config';
import { getSelectedShips } from '@src/features/XIT/ACT/material-groups/ship-repair/bill';

act.addAction({
  type: 'Ship Repair',
  shortDescription: 'Repair the ships of a Ship Repair material group',
  description: action => (action.group ? `Repair the ships of group [${action.group}]` : '--'),
  editComponent: Edit,
  generateSteps: async ({ data, getMaterialGroupConfig, getMaterialGroupPlanet, emitStep }) => {
    const config = getMaterialGroupConfig(data.group) as Config | undefined;
    for (const ship of getSelectedShips(getMaterialGroupPlanet(data.group), config?.ships)) {
      emitStep(SHP_REPAIR({ shipId: ship.id }));
    }
  },
});
