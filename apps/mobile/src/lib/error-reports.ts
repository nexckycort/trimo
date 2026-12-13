import { File, Paths } from 'expo-file-system'

const preferenceFile = () => new File(Paths.document, 'error-reports.txt')

export const savedErrorReports = () => {
  const file = preferenceFile()
  return !file.exists || file.textSync().trim() !== 'off'
}

export const saveErrorReports = (enabled: boolean) =>
  preferenceFile().write(enabled ? 'on' : 'off')
