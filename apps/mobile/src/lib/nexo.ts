import { createNexo } from '@nexckycort/nexo'
import { reportNativeCrash } from '@nexckycort/nexo/react-native'
import Constants from 'expo-constants'
import { File } from 'expo-file-system'
import * as Updates from 'expo-updates'
import { Platform } from 'react-native'
import { appVersion } from './app-version'
import { withoutUserContentIn } from './crash-privacy'
import { causeFingerprint } from './error-causes'
import { savedErrorReports, saveErrorReports } from './error-reports'
import { createFileStorage } from './file-storage'
import { FLAG_DEFAULTS } from './flag-defaults'
import { libraryDir } from './library'

declare module '@nexckycort/nexo' {
  interface Register {
    flags: typeof FLAG_DEFAULTS
  }
}

const deviceModel = () =>
  Platform.OS === 'android'
    ? {
        manufacturer: Platform.constants.Manufacturer,
        model: Platform.constants.Model,
      }
    : {}

export const nexo = createNexo({
  endpoint: process.env.EXPO_PUBLIC_NEXO_URL,
  publicKey: process.env.EXPO_PUBLIC_NEXO_KEY,
  app: {
    version: appVersion(Constants.expoConfig, Platform.OS),
    buildNumber:
      Constants.expoConfig?.ios?.buildNumber ??
      Constants.expoConfig?.android?.versionCode?.toString(),
    platform: Platform.OS,
    updateId: Updates.updateId,
    runtimeVersion: Updates.runtimeVersion,
    channel: Updates.channel,
  },
  device: { osVersion: String(Platform.Version), ...deviceModel() },
  storage: createFileStorage((name) => new File(libraryDir('nexo'), name)),
  defaults: FLAG_DEFAULTS,
  reportErrors: savedErrorReports(),
})

reportNativeCrash(withoutUserContentIn(nexo))

export const setErrorReports = async (enabled: boolean) => {
  nexo.setErrorReporting(enabled)
  await saveErrorReports(enabled)
}

export const reportError = (
  error: unknown,
  tags: { area: string } & Record<string, string>,
  extra?: Record<string, unknown>
) =>
  nexo.captureException(error, {
    tags,
    extra,
    fingerprint: causeFingerprint(tags.area, error),
  })

export const reportAndReturn =
  <T>(area: string, fallback: T) =>
  (error: unknown) => {
    reportError(error, { area })
    return fallback
  }
