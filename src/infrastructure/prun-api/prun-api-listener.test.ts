import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Middleware } from '@src/infrastructure/prun-api/socket-io-middleware';
import type { Message } from '@src/infrastructure/prun-api/prun-api-listener';

const captured = vi.hoisted(() => {
  vi.stubGlobal('window', { addEventListener: () => {} });
  vi.stubGlobal('location', { hash: '' });
  return { middleware: undefined as unknown };
});

vi.mock('@src/infrastructure/prun-api/socket-io-middleware', () => ({
  default: (middleware: unknown) => (captured.middleware = middleware),
}));

import { listenPrunApi } from '@src/infrastructure/prun-api/prun-api-listener';
import { context } from '@src/infrastructure/prun-api/data/screens';
import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { contractsStore } from '@src/infrastructure/prun-api/data/contracts';

listenPrunApi();
const middleware = captured.middleware as Middleware<Message>;

async function send(messageType: string, payload: unknown) {
  await middleware.onMessage({ messageType, payload });
}

async function sendStartup() {
  await send('USER_DATA', {
    contexts: [
      { id: 'company', type: 'COMPANY' },
      { id: 'gov', type: 'GOVERNMENT' },
    ],
  });
  await send('ALERTS_ALERTS', { alerts: [{ id: 'alert', contextId: 'gov', seen: false }] });
  await send('CONTRACTS_CONTRACTS', { contracts: [{ id: 'contract' }] });
  await send('ACTION_COMPLETED', {
    message: { messageType: 'CONTRACTS_CONTRACT', payload: { id: 'wrapped' } },
  });
}

describe('messages by context', () => {
  beforeEach(() => middleware.onOpen());

  it.each([undefined, 'company'])('stores everything in the company context (%s)', async id => {
    context.value = id;
    await sendStartup();
    expect(alertsStore.all.value).toHaveLength(1);
    expect(contractsStore.all.value?.map(x => x.id)).toEqual(['contract', 'wrapped']);
  });

  it('stores alerts but not contracts in a government context', async () => {
    context.value = 'gov';
    await sendStartup();
    expect(alertsStore.all.value).toHaveLength(1);
    expect(contractsStore.fetched.value).toBe(false);
    expect(contractsStore.getById('wrapped')).toBeUndefined();
  });
});
