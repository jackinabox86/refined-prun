import Agent from './Agent.vue';
import ExecuteAll from './ExecuteAll.vue';
import ExecuteStoredPackage from './ExecuteStoredPackage.vue';

xit.add({
  command: ['AGENT', 'AGT'],
  name: 'Agent',
  description: 'Lists action packages synced via the private refined-agent channel.',
  optionalParameters: 'Message ID or ALL',
  component: params => {
    if (params.length === 0) {
      return Agent;
    }
    return params[0]!.toUpperCase() === 'ALL' ? ExecuteAll : ExecuteStoredPackage;
  },
});
