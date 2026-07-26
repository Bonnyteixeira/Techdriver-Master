import * as Device from 'expo-device';
import { Platform } from 'react-native';

export const device = {
  getInfo() {
    return {
      brand: Device.brand,
      modelName: Device.modelName,
      osName: Device.osName,
      osVersion: Device.osVersion,
      platform: Platform.OS,
      isDevice: Device.isDevice,
    };
  },

  isPhysicalDevice(): boolean {
    return Device.isDevice;
  },

  isRooted(): boolean {
    // Expo Device does not provide this natively; integrate a native module if required
    return false;
  },
};
