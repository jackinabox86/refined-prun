import { onApiMessage } from '@src/infrastructure/prun-api/data/api-messages';

const disabledTypes = shallowRef(new Set<PrunApi.AlertType>());

onApiMessage({
  CLIENT_CONNECTION_OPENED() {
    disabledTypes.value = new Set();
  },
  NOTIFICATIONS_CONFIG(data: PrunApi.NotificationConfig) {
    disabledTypes.value = new Set(
      data.inGameAlertSettings.filter(x => !x.isEnabled).map(x => x.alertType),
    );
  },
});

export const notificationConfigStore = {
  // Types the player turned off in the game's in-game notification settings.
  disabledTypes,
};
