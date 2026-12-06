import { expect, test } from 'bun:test'
import { createFontResolver, FALLBACK_FAMILY } from './families.ts'

test('uses a loaded font and falls back to the system font', () => {
  const resolver = createFontResolver(new Set(['system', 'Poppins-Bold']))
  expect(resolver.familyOf('Poppins-Bold')).toBe('"Poppins-Bold"')
  expect(resolver.familyOf('system')).toBe('"TrimoSystem"')
  expect(resolver.familyOf('Missing-Font')).toBe('"TrimoSystem"')
  expect([...resolver.missing]).toEqual(['Missing-Font'])
})

test('falls back to sans-serif when the system font failed to load', () => {
  const resolver = createFontResolver(new Set(['Anton-Regular']))
  expect(resolver.familyOf('system')).toBe(FALLBACK_FAMILY)
  expect(resolver.familyOf('Lobster-Regular')).toBe(FALLBACK_FAMILY)
  expect([...resolver.missing].sort()).toEqual(['Lobster-Regular', 'system'])
})
