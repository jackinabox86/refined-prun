// A type the game adds later may come without data.
export function getAlertData<T>(alert: PrunApi.Alert, key: string) {
  return alert.data?.find(x => x.key === key)?.value as T | null | undefined;
}

export function getAlertAddress(alert: PrunApi.Alert, key: string) {
  return getAlertData<{ address?: PrunApi.Address }>(alert, key)?.address;
}
