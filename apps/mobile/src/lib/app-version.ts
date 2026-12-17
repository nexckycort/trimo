import type { ExpoConfig } from 'expo/config'

export const appVersion = (
  config: Pick<ExpoConfig, 'version' | 'ios'> | null,
  platform: string
) => (platform === 'ios' ? config?.ios?.version : undefined) ?? config?.version
