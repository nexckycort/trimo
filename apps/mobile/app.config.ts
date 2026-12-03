import type { ExpoConfig } from 'expo/config'
import { type ConfigPlugin, withGradleProperties } from 'expo/config-plugins'

const EAS_PROJECT_ID = '48bdcb9d-724c-4415-8b45-d8bd20d91fbc'

const config: ExpoConfig = {
  name: 'Trimo',
  slug: 'trimo',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'trimo',
  userInterfaceStyle: 'dark',
  runtimeVersion: { policy: 'fingerprint' },
  updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  ios: {
    bundleIdentifier: 'com.vornway.trimo',
    supportsTablet: true,
  },
  android: {
    package: 'com.vornway.trimo',
    adaptiveIcon: {
      backgroundColor: '#0B0B0F',
      backgroundImage: './assets/images/android-icon-background.png',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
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
      {
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: '#0B0B0F',
      },
    ],
  ],
  experiments: { reactCompiler: true, typedRoutes: true },
  extra: { eas: { projectId: EAS_PROJECT_ID } },
  owner: 'vornway',
}

const GRADLE_PROPERTIES = {
  reactNativeArchitectures: 'armeabi-v7a,arm64-v8a',
  'org.gradle.jvmargs': '-Xmx4g -XX:MaxMetaspaceSize=1g',
  'org.gradle.workers.max': '2',
  'kotlin.compiler.execution.strategy': 'in-process',
}

const withReleaseGradle: ConfigPlugin = (expoConfig) =>
  withGradleProperties(expoConfig, (gradle) => {
    gradle.modResults = [
      ...gradle.modResults.filter(
        (item) => item.type !== 'property' || !(item.key in GRADLE_PROPERTIES)
      ),
      ...Object.entries(GRADLE_PROPERTIES).map(([key, value]) => ({
        type: 'property' as const,
        key,
        value,
      })),
    ]
    return gradle
  })

export default withReleaseGradle({
  ...config,
  version: process.env.MOBILE_VERSION ?? config.version,
})
