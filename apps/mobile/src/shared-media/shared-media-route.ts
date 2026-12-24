import { survivingTheRouterDecode } from '@/project-io/import-route'

const SEPARATOR = '\n'

export const sharedMediaPath = (uris: readonly string[]) =>
  `/share?media=${encodeURIComponent(survivingTheRouterDecode(uris.join(SEPARATOR)))}`

export const sharedMediaUris = (param: string) =>
  param.split(SEPARATOR).filter((uri) => uri !== '')

export const isShareIntent = (path: string) =>
  /^[a-z][a-z0-9+.-]*:\/\/expo-sharing\/?$/i.test(path)
