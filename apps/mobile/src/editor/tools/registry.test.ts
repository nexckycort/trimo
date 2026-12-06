import { expect, test } from 'bun:test'

const source = await Bun.file(new URL('registry.ts', import.meta.url)).text()

const sorted = (names: string[]) => names.toSorted((a, b) => a.localeCompare(b))

test('feature tool arrays are registered in alphabetical order', () => {
  const imports = [...source.matchAll(/^import \{ (\w+Tools) \} from/gm)].map(
    (match) => match[1] ?? ''
  )
  const spreads = [...source.matchAll(/^ {2}\.\.\.(\w+Tools),$/gm)].map(
    (match) => match[1] ?? ''
  )
  expect(imports).toEqual(sorted(imports))
  expect(spreads).toEqual(imports)
})
