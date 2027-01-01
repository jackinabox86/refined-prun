import '@src/features/XIT/ACT/actions/ship-repair/ship-repair-action';

import ShipRepairActWindow from '@src/features/XIT/ACT/actions/ship-repair/ShipRepairActWindow.vue';

xit.add({
  command: 'SHIPREPAIRACT',
  name: 'REPAIR SHIPS AT EXCHANGES',
  description: 'Buys missing materials and repairs the ships you pick at any exchange.',
  component: () => ShipRepairActWindow,
  bufferSize: [450, 450],
});
