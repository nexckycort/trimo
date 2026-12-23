import { createNexo } from '@nexckycort/nexo'
import Constants from 'expo-constants'
import { Directory, File, Paths } from 'expo-file-system'
import * as Updates from 'expo-updates'
import { Platform } from 'react-native'
import { appVersion } from './app-version'
import { causeFingerprint } from './error-causes'
import { savedErrorReports, saveErrorReports } from './error-reports'
import { createFileStorage } from './file-storage'
import { FLAG_DEFAULTS } from './flag-defaults'

declare module '@nexckycort/nexo' {
  interface Register {
    flags: typeof FLAG_DEFAULTS
  }
}

const storageDir = () => {
  const dir = new Directory(Paths.document, 'nexo')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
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
  storage: createFileStorage((name) => new File(storageDir(), name)),
  defaults: FLAG_DEFAULTS,
  reportErrors: savedErrorReports(),
})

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
