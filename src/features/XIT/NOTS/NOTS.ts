import NOTS from './NOTS.vue';

xit.add({
  command: ['NOTS'],
  name: 'NOTIFICATIONS',
  description: 'Shows notifications in tabs by category, with a to-do list.',
  optionalParameters: 'Tab name',
  contextItems: () => [{ cmd: 'NOTS' }, { cmd: 'XIT TODO NOTS' }],
  component: () => NOTS,
  bufferSize: [560, 500],
});
