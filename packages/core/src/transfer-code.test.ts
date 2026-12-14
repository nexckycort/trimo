import { describe, expect, test } from 'bun:test'
import {
  formatTransferCode,
  isPrivateIpv4,
  isTransferOrigin,
  normalizeTransferSecret,
  parseTransferCode,
  transferSecret,
  transferToken,
} from './transfer-code.ts'

const ranges = [
  '10.2.3.4',
  '172.16.1.2',
  '192.168.1.2',
  '169.254.1.2',
  '100.64.1.2',
]

describe('transfer codes', () => {
  test('round trips an address from each private range', () => {
    for (const host of ranges) {
      const code = formatTransferCode({ host, port: 43210, secret: 'ABC123' })
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/)
      expect(parseTransferCode(code)).toEqual({
        host,
        port: 43210,
        secret: 'ABC123',
      })
    }
  })

  test('rejects public addresses, bad pad bits, low ports and wrong lengths', () => {
    expect(isPrivateIpv4('8.8.8.8')).toBe(false)
    expect(() =>
      formatTransferCode({ host: '8.8.8.8', port: 8080, secret: 'ABC123' })
    ).toThrow()
    expect(() =>
      formatTransferCode({ host: '10.0.0.1', port: 80, secret: 'ABC123' })
    ).toThrow()
    const code = formatTransferCode({
      host: '10.0.0.1',
      port: 8080,
      secret: 'ABC123',
    })
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
    const digits = code.replace(/-/g, '').split('')
    digits[9] = alphabet[alphabet.indexOf(digits[9] ?? '0') ^ 1]!
    expect(parseTransferCode(digits.join(''))).toBeNull()
    const bits = Array.from(code.replace(/-/g, '')).flatMap((char) =>
      Array.from(
        { length: 5 },
        (_, index) => (alphabet.indexOf(char) >> (4 - index)) & 1
      )
    )
    bits.fill(0, 32, 48)
    const lowPortCode = Array.from(
      { length: 16 },
      (_, index) =>
        alphabet[
          bits
            .slice(index * 5, index * 5 + 5)
            .reduce((value, bit) => value * 2 + bit, 0)
        ]
    ).join('')
    expect(parseTransferCode(lowPortCode)).toBeNull()
    expect(parseTransferCode(`${code}0`)).toBeNull()
  })

  test('normalizes case, separators and Crockford lookalikes', () => {
    expect(normalizeTransferSecret(' oI-l 234 ')).toBe('011234')
    const code = formatTransferCode({
      host: '10.0.0.1',
      port: 8080,
      secret: 'ABC123',
    })
    expect(
      parseTransferCode(
        code
          .toLowerCase()
          .replace(/0/g, 'O')
          .replace(/1/g, 'l')
          .replace(/-/g, ' ')
      )
    ).toEqual({ host: '10.0.0.1', port: 8080, secret: 'ABC123' })
  })

  test('creates secret and token strings from caller randomness', () => {
    expect(transferSecret(new Uint8Array([255, 255, 255, 255]))).toBe('ZZZZZZ')
    expect(transferToken(new Uint8Array(32))).toBe('A'.repeat(42) + 'A')
    expect(
      transferToken(Uint8Array.from({ length: 32 }, (_, index) => index))
    ).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  test('keeps the editor origin allowlist shared with the agent bridge', () => {
    expect(isTransferOrigin('https://trimo-editor.evuo.cc')).toBe(true)
    expect(isTransferOrigin('https://preview.trimo-web.pages.dev')).toBe(true)
    expect(isTransferOrigin('https://evil.pages.dev')).toBe(false)
    expect(
      isTransferOrigin('https://custom.example', ['https://custom.example'])
    ).toBe(true)
  })
})
