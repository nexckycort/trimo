export const FLAG_DEFAULTS = {
  'export-gif': true,
  'export-audio': true,
  'export-fcpxml': true,
} satisfies Record<string, boolean | string | number>

export type FlagKey = keyof typeof FLAG_DEFAULTS
