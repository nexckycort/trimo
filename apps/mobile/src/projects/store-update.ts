const stores = {
  android: 'https://play.google.com/store/apps/details?id=com.vornway.trimo2',
  ios: 'https://apps.apple.com/app/id6843011187',
}

const versionCode = (version: string | null) => {
  if (!version || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) return null
  return version
    .split('.')
    .reduce((code, part) => code * 100_000 + Number(part), 0)
}

export const storeUpdate = (
  enabled: boolean,
  platform: string,
  installed: string | null,
  version: string,
  notes: string
) => {
  if (!enabled || (platform !== 'ios' && platform !== 'android')) return null
  if (!notes.trim()) return null
  const current = versionCode(installed)
  const target = versionCode(version)
  if (current === null || target === null || current >= target) return null
  return { version, notes: notes.trim(), url: stores[platform] }
}

const WEEK = 7 * 24 * 60 * 60 * 1000

export const postponed = (saved: string, version: string, now: number) => {
  const [target, time] = saved.split(':')
  const elapsed = now - Number(time)
  return target === version && elapsed >= 0 && elapsed < WEEK
}
