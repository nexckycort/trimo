import {
  EXPORT_FORMATS,
  type ExportFormat,
  type ExportPreference,
} from './export.ts'

export const enabledExportFormats = (
  enabled: Record<Exclude<ExportFormat, 'video'>, boolean>
) => EXPORT_FORMATS.filter((format) => format === 'video' || enabled[format])

export const withEnabledFormat = (
  preference: ExportPreference,
  formats: readonly ExportFormat[]
): ExportPreference =>
  preference.format === undefined || formats.includes(preference.format)
    ? preference
    : { ...preference, format: 'video' }
