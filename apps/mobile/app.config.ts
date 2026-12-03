import type { ExpoConfig } from 'expo/config'

const config: ExpoConfig = {
  name: 'Trimo',
  slug: 'trimo',
  version: process.env.MOBILE_VERSION ?? '0.0.0',
  orientation: 'portrait',
  scheme: 'trimo',
  userInterfaceStyle: 'dark',
  ios: {
    bundleIdentifier: 'app.trimo',
    supportsTablet: true,
  },
  android: {
    package: 'app.trimo',
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECORD_AUDIO',
    ],
  },
  plugins: [
    'expo-router',
    [
      'expo-image-picker',
      {
        photosPermission:
          'Trimo needs access to your photos and videos to add them to your projects.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    [
      'expo-splash-screen',
      { backgroundColor: '#0B0B0F', resizeMode: 'contain' },
    ],
  ],
  experiments: { reactCompiler: true, typedRoutes: true },
}

export default config
