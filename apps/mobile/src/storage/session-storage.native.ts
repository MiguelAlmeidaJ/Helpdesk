import * as SecureStore from 'expo-secure-store';

const refreshKey = 'allterus.refresh-token';

export const sessionStorage = {
  getRefreshToken: () => SecureStore.getItemAsync(refreshKey),
  setRefreshToken: (token: string) =>
    SecureStore.setItemAsync(refreshKey, token, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
    }),
  clear: () => SecureStore.deleteItemAsync(refreshKey)
};
