import { copyFileSync } from 'node:fs'
import path from 'node:path'
import type { ExpoConfig } from 'expo/config'
import {
  type ConfigPlugin,
  withAndroidManifest,
  withDangerousMod,
  withGradleProperties,
  withProjectBuildGradle,
  withSettingsGradle,
} from 'expo/config-plugins'
import { themes } from '../../packages/theme/src/index.ts'

const EAS_PROJECT_ID = '48bdcb9d-724c-4415-8b45-d8bd20d91fbc'

const CAMERA_PERMISSION =
  'Trimo uses the camera to record videos for your projects.'

const MICROPHONE_PERMISSION =
  'Trimo uses the microphone to record sound with your videos and voice-overs.'
const PROJECT_FILE_UTI = 'com.vornway.trimo.project'
const PROJECT_FILE_MIME = 'application/vnd.trimo.project'
const LINK_HOST = 'trimo.evuo.cc'

const config: ExpoConfig = {
  name: 'Trimo',
  slug: 'trimo',
  version: '1.26.0',
  orientation: 'default',
  icon: './assets/images/icon.png',
  scheme: 'trimo',
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'fingerprint' },
  updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  ios: {
    bundleIdentifier: 'com.vornway.trimo',
    supportsTablet: true,
    associatedDomains: [`applinks:${LINK_HOST}`],
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      'UISupportedInterfaceOrientations~iphone': [
        'UIInterfaceOrientationPortrait',
      ],
      PHPhotoLibraryPreventAutomaticLimitedAccessAlert: true,
      NSPhotoLibraryAddUsageDescription:
        'Trimo saves the videos you export to your photo library.',
      NSSpeechRecognitionUsageDescription:
        'Trimo turns the speech in your videos into captions on your device. Your audio never leaves your phone.',
      NSLocalNetworkUsageDescription:
        'Trimo uses your Wi-Fi network to send projects to and receive them from the web editor on your computer.',
      LSSupportsOpeningDocumentsInPlace: false,
      CFBundleDocumentTypes: [
        {
          CFBundleTypeName: 'Trimo project',
          CFBundleTypeRole: 'Editor',
          LSHandlerRank: 'Owner',
          LSItemContentTypes: [PROJECT_FILE_UTI],
        },
        {
          CFBundleTypeName: 'Video or photo',
          CFBundleTypeRole: 'Viewer',
          LSHandlerRank: 'Alternate',
          LSItemContentTypes: [
            'public.mpeg-4',
            'com.apple.quicktime-movie',
            'com.apple.m4v-video',
            'public.3gpp',
            'public.jpeg',
            'public.png',
            'public.heic',
            'public.heif',
          ],
        },
      ],
      UTExportedTypeDeclarations: [
        {
          UTTypeIdentifier: PROJECT_FILE_UTI,
          UTTypeDescription: 'Trimo project',
          UTTypeConformsTo: ['public.data', 'public.content'],
          UTTypeTagSpecification: {
            'public.filename-extension': ['trimo'],
            'public.mime-type': [PROJECT_FILE_MIME],
          },
        },
      ],
    },
  },
  android: {
    package: 'com.vornway.trimo2',
    adaptiveIcon: {
      backgroundColor: themes.dark.primary,
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-foreground.png',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        category: ['DEFAULT', 'BROWSABLE'],
        data: [{ scheme: 'https', host: LINK_HOST, pathPrefix: '/f' }],
      },
      {
        action: 'VIEW',
        category: ['DEFAULT', 'BROWSABLE'],
        data: [
          { scheme: 'content', mimeType: PROJECT_FILE_MIME },
          { scheme: 'file', mimeType: PROJECT_FILE_MIME },
        ],
      },
      {
        action: 'VIEW',
        category: ['DEFAULT', 'BROWSABLE'],
        data: ['application/octet-stream', 'application/zip'].flatMap(
          (mimeType) =>
            ['content', 'file'].map((scheme) => ({
              scheme,
              host: '*',
              mimeType,
              pathPattern: '.*\\.trimo',
            }))
        ),
      },
    ],
    blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW'],
  },
  locales: { es: './locales/es.json' },
  plugins: [
    './plugins/withAndroidStartup.cjs',
    './plugins/withFreshLaunchIntent.cjs',
    'expo-router',
    [
      'expo-sharing',
      {
        ios: { enabled: false },
        android: {
          enabled: true,
          singleShareMimeTypes: ['video/*', 'image/*'],
          multipleShareMimeTypes: ['video/*', 'image/*'],
        },
      },
    ],
    [
      'expo-font',
      {
        fonts: ['./modules/trimo-engine/fonts'],
        ios: { fonts: ['./assets/fonts/Geist.ttf'] },
        android: {
          fonts: [
            {
              fontFamily: 'Geist',
              path: './assets/fonts/Geist.ttf',
              fontDefinitions: [400, 500, 600, 700, 800].map((weight) => ({
                weight,
              })),
            },
          ],
        },
      },
    ],
    [
      'expo-localization',
      { supportedLocales: { ios: ['en', 'es'], android: ['en', 'es'] } },
    ],
    [
      'expo-image-picker',
      {
        photosPermission:
          'Trimo plays the videos you add to your projects straight from your photo library, so they do not take up space twice.',
        cameraPermission: CAMERA_PERMISSION,
        microphonePermission: MICROPHONE_PERMISSION,
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: CAMERA_PERMISSION,
        microphonePermission: MICROPHONE_PERMISSION,
        recordAudioAndroid: true,
        barcodeScannerEnabled: false,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission: MICROPHONE_PERMISSION,
        enableBackgroundPlayback: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: themes.light.background,
        dark: {
          image: './assets/images/splash-icon-dark.png',
          backgroundColor: themes.dark.background,
        },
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

const CMAKE_JOB_POOLS = `
subprojects { project ->
  project.plugins.withId('com.android.library') {
    def jobs = System.getProperty('trimo.cmakeJobs')
    if (jobs) project.android.defaultConfig.externalNativeBuild.cmake.arguments(
      "-DCMAKE_JOB_POOLS=compile=\${jobs};link=1",
      '-DCMAKE_JOB_POOL_COMPILE=compile',
      '-DCMAKE_JOB_POOL_LINK=link'
    )
  }
}
`

const withCmakeJobPools: ConfigPlugin = (expoConfig) =>
  withProjectBuildGradle(expoConfig, (gradle) => {
    if (!gradle.modResults.contents.includes('trimo.cmakeJobs'))
      gradle.modResults.contents += CMAKE_JOB_POOLS
    return gradle
  })

const BENCHMARK_MODULE = `
if (providers.gradleProperty('trimo.benchmark').isPresent()) {
  include ':benchmark'
  project(':benchmark').projectDir = new File(rootDir, '../benchmark')
}
`

const withBenchmark: ConfigPlugin = (expoConfig) =>
  withAndroidManifest(
    withSettingsGradle(expoConfig, (gradle) => {
      if (!gradle.modResults.contents.includes('trimo.benchmark'))
        gradle.modResults.contents += BENCHMARK_MODULE
      return gradle
    }),
    (manifest) => {
      manifest.modResults.manifest.application?.forEach((application) =>
        Object.assign(application, {
          profileable: [{ $: { 'android:shell': 'true' } }],
        })
      )
      return manifest
    }
  )

const withBaselineProfile: ConfigPlugin = (expoConfig) =>
  withDangerousMod(expoConfig, [
    'android',
    (modConfig) => {
      copyFileSync(
        path.join(modConfig.modRequest.projectRoot, 'baseline-prof.txt'),
        path.join(
          modConfig.modRequest.platformProjectRoot,
          'app/src/main/baseline-prof.txt'
        )
      )
      return modConfig
    },
  ])

export default withBaselineProfile(
  withBenchmark(withCmakeJobPools(withReleaseGradle(config)))
)
