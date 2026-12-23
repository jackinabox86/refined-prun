declare namespace PrunApi {
  interface NotificationConfig {
    inGameAlertSettings: InGameAlertSetting[];
  }

  interface InGameAlertSetting {
    alertType: AlertType;
    isEnabled: boolean;
  }
}
