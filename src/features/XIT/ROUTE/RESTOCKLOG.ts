import RESTOCKLOG from '@src/features/XIT/ROUTE/RESTOCKLOG.vue';

xit.add({
  command: 'RESTOCKLOG',
  name: 'ROUTE RESTOCK LOG',
  description: 'Shows why each material and amount is on the route restock bill.',
  optionalParameters: 'Exchange Code',
  component: () => RESTOCKLOG,
  bufferSize: [560, 480],
});
