import { describe, expect, test } from 'bun:test'
import { formatPairing, isAllowedOrigin, parsePairing } from './pairing.ts'

describe('pairing', () => {
  test('round trips valid codes and rejects invalid ports or tokens', () => {
    const token = 'A'.repeat(43)
    expect(parsePairing(formatPairing(12345, token))).toEqual({
      port: 12345,
      token,
    })
    expect(parsePairing(`1023.${token}`)).toBeNull()
    expect(parsePairing(`65536.${token}`)).toBeNull()
    expect(parsePairing('12.bad')).toBeNull()
  })

  test('allows only configured Trimo origins', () => {
    expect(isAllowedOrigin('https://trimo-editor.nyv.app')).toBe(true)
    expect(isAllowedOrigin('https://preview-1.trimo-web.pages.dev')).toBe(true)
    expect(isAllowedOrigin('https://evil.pages.dev')).toBe(false)
    expect(isAllowedOrigin('https://trimo-web.pages.dev.evil.com')).toBe(false)
    expect(
      isAllowedOrigin('https://custom.example', ['https://custom.example'])
    ).toBe(true)
  })
})
