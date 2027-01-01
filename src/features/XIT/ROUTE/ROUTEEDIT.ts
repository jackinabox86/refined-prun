import ROUTEEDIT from '@src/features/XIT/ROUTE/ROUTEEDIT.vue';

xit.add({
  command: 'ROUTEEDIT',
  name: 'ROUTE EDIT',
  description: 'Edit a saved game route, then apply only the changes with XIT RTEXEC.',
  optionalParameters: 'Game Route Id',
  component: () => ROUTEEDIT,
  bufferSize: [760, 600],
});
