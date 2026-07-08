import type { ExpoConfig } from 'expo/config'

const config: ExpoConfig = {
  name: 'EazeCharge',
  slug: 'eazecharge',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  splash: {
    image: './assets/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#0A0A0F',
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.eazecharge.app',
    infoPlist: {
      NSLocationWhenInUseUsageDescription: 'EazeCharge needs your location to find nearby EV chargers.',
      NSLocationAlwaysUsageDescription: 'EazeCharge uses your location to alert you about nearby chargers.',
    },
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0A0A0F',
    },
    package: 'com.eazecharge.app',
    permissions: [
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'VIBRATE',
      'RECEIVE_BOOT_COMPLETED',
    ],
  },
  web: {
    favicon: './assets/favicon.png',
    bundler: 'metro',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: 'Allow EazeCharge to use your location.',
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/notification-icon.png',
        color: '#00D4FF',
        sounds: [],
      },
    ],
  ],
  scheme: 'eazecharge',
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001',
    mapboxToken: process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '',
    eas: { projectId: 'YOUR_EAS_PROJECT_ID' },
  },
}

export default config
