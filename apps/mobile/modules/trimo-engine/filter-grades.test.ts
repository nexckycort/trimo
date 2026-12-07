import { expect, test } from 'bun:test'
import { FILTER_GRADES } from '@trimo/core'

const source = (path: string) => Bun.file(new URL(path, import.meta.url)).text()

const gradeIn = (text: string, kind: string) => {
  const start = text.indexOf(`"${kind}"`)
  const [body = ''] = text.slice(start, text.indexOf(')', start) + 1).split(']')
  return [...body.slice(kind.length + 2).matchAll(/-?\d+(\.\d+)?/g)].map(
    ([number]) => Number(number)
  )
}

const platforms = {
  android: './android/src/main/java/expo/modules/trimoengine/FilterEffects.kt',
  ios: './ios/VideoFilters.swift',
}

Object.entries(platforms).forEach(([platform, path]) =>
  test(`${platform} renders the core grades with the same numbers`, async () => {
    const text = await source(path)
    Object.entries(FILTER_GRADES).forEach(([kind, rows]) =>
      expect({ kind, rows: gradeIn(text, kind) }).toEqual({
        kind,
        rows: [...rows],
      })
    )
  })
)
