import '@src/features/XIT/ACT/actions/cx-buy/cx-buy';
import '@src/features/XIT/ACT/actions/ship-repair/ship-repair-action';
import '@src/features/XIT/ACT/material-groups/ship-repair/ship-repair';

import ShipRepairActWindow from '@src/features/XIT/ACT/actions/ship-repair/ShipRepairActWindow.vue';

xit.add({
  command: 'SHIPREPAIRACT',
  name: 'SHIP REPAIR - ANT',
  description: 'Buys the missing materials on AI1 and repairs your ships docked at ANT.',
  component: () => ShipRepairActWindow,
});
