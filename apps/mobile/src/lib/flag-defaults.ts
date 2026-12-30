export const FLAG_DEFAULTS = {
  'store-update': false,
  'store-update-android-version': '',
  'store-update-android-en': '',
  'store-update-android-es': '',
  'store-update-ios-version': '',
  'store-update-ios-en': '',
  'store-update-ios-es': '',
  'export-gif': true,
  'export-audio': true,
  'export-fcpxml': true,
} satisfies Record<string, boolean | string | number>

export type FlagKey = keyof typeof FLAG_DEFAULTS
