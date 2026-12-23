import NOTS from './NOTS.vue';

xit.add({
  command: ['NOTS'],
  name: 'NOTIFICATIONS',
  description: 'Shows notifications in tabs by category, with a to-do list.',
  optionalParameters: 'Tab name',
  component: () => NOTS,
  bufferSize: [560, 500],
});
