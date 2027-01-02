import { Option, Schema } from 'effect'

const stores = {
  android: {
    lookup: 'https://trimo.evuo.cc/store-version/android',
    listing: 'https://play.google.com/store/apps/details?id=com.vornway.trimo2',
  },
  ios: {
    lookup: 'https://itunes.apple.com/lookup?id=6843011187',
    listing: 'https://apps.apple.com/app/id6843011187',
  },
}

export const storeFor = (platform: string) =>
  platform === 'ios' || platform === 'android' ? stores[platform] : null

const versionCode = (version: string | null) => {
  if (!version || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) return null
  return version
    .split('.')
    .reduce((code, part) => code * 100_000 + Number(part), 0)
}

const LookupSchema = Schema.Struct({
  results: Schema.Array(Schema.Struct({ version: Schema.String })),
})

const decodeLookup = Schema.decodeUnknownOption(
  Schema.fromJsonString(LookupSchema)
)

export const publishedVersion = (json: string) => {
  const version = Option.getOrNull(decodeLookup(json))?.results[0]?.version
  return version && versionCode(version) !== null ? version : null
}

const ReleaseSchema = Schema.Struct({
  version: Schema.String,
  postponedAt: Schema.optional(Schema.Number),
})

export type Release = typeof ReleaseSchema.Type

const decodeSaved = Schema.decodeUnknownOption(
  Schema.fromJsonString(ReleaseSchema)
)

export const decodeRelease = (json: string) =>
  Option.getOrNull(decodeSaved(json))

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export const shouldOffer = (
  release: Release | null,
  installed: string | null,
  now: number
) => {
  const current = versionCode(installed)
  const target = versionCode(release?.version ?? null)
  if (current === null || target === null || current >= target) return false
  const elapsed = now - (release?.postponedAt ?? Number.NEGATIVE_INFINITY)
  return elapsed < 0 || elapsed >= WEEK_MS
}
