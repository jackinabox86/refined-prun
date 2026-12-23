import socketIOMiddleware, { Middleware } from './socket-io-middleware';
import { dispatch } from '@src/infrastructure/prun-api/data/api-messages';
import { isCompanyContext } from '@src/infrastructure/prun-api/data/active-context';
import { startMeasure, stopMeasure } from '@src/utils/performance-measure';
import { watchUntil } from '@src/utils/watch';

export interface Message {
  messageType?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload?: { message: Message } | any;
}

export const initialApiLoadingComplete = ref(false);

// In a government context, the game sends the government's contracts, balances and screens in the
// same messages as the company's. Only messages that mean the same in every context may reach the
// stores there.
const contextNeutralMessages = new Set([
  'ALERTS_ALERT',
  'ALERTS_ALERTS',
  'ALERTS_ALERTS_DELETED',
  'USER_DATA',
  'WORLD_MATERIAL_CATEGORIES',
]);

const middleware: Middleware<Message> = {
  onOpen: function () {
    const storeAction = {
      type: 'CLIENT_CONNECTION_OPENED',
      data: undefined,
    };
    dispatch(storeAction);
  },
  onMessage: async message => {
    return (await processEvent(message)) ?? false;
  },
  dispatchClientMessage: ref(undefined),
};

export function listenPrunApi() {
  socketIOMiddleware<Message>(middleware);
}

export const isRecordingPrunLog = ref(false);
export const prunLog = ref([] as Message[]);

async function processEvent(message: Message | undefined) {
  if (!message || !message.messageType || !message.payload) {
    return;
  }

  startMeasure(message.messageType);

  try {
    if (message.messageType === 'ACTION_COMPLETED') {
      return processEvent(message.payload.message);
    } else {
      if (!isCompanyContext.value && !contextNeutralMessages.has(message.messageType)) {
        return;
      }
      if (isRecordingPrunLog.value) {
        prunLog.value.push(message);
      }
      const storeAction = {
        type: message.messageType,
        data: message.payload,
      };
      const result = dispatch(storeAction);
      // Block the COMPANY_DATA message until the initial loading is complete
      // so refined prun could load before the base game.
      if (message.messageType === 'COMPANY_DATA' && !initialApiLoadingComplete.value) {
        await watchUntil(() => initialApiLoadingComplete.value);
      }
      return result;
    }
  } finally {
    stopMeasure();
  }
}

export const canDispatchClientPrunMessage = computed(
  () => !!middleware.dispatchClientMessage.value,
);

export function dispatchClientPrunMessage(message: Message) {
  if (!middleware.dispatchClientMessage.value) {
    return false;
  }
  middleware.dispatchClientMessage.value(message);
  return true;
}
