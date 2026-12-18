const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const PRIVATE_RANGES = [
  { start: 0x0a000000, end: 0x0affffff },
  { start: 0xac100000, end: 0xac1fffff },
  { start: 0xc0a80000, end: 0xc0a8ffff },
  { start: 0xa9fe0000, end: 0xa9feffff },
  { start: 0x64400000, end: 0x647fffff },
] as const

export const TRANSFER_ORIGIN_PATTERNS: readonly string[] = [
  '^https://trimo-editor\\.evuo\\.cc$',
  '^https://trimo-web\\.pages\\.dev$',
  '^https://[a-z0-9-]+\\.trimo-web\\.pages\\.dev$',
  '^http://(localhost|127\\.0\\.0\\.1):[0-9]+$',
]

export const isTransferOrigin = (
  origin: string,
  extra: readonly string[] = []
) =>
  extra.includes(origin) ||
  TRANSFER_ORIGIN_PATTERNS.some((pattern) => new RegExp(pattern).test(origin))

export const isPrivateIpv4 = (host: string) => {
  const parts = host.split('.').map(Number)
  if (
    parts.length !== 4 ||
    parts.some(
      (part, index) =>
        !/^\d{1,3}$/.test(host.split('.')[index]!) || part < 0 || part > 255
    )
  )
    return false
  const address = parts.reduce((value, part) => value * 256 + part, 0)
  return PRIVATE_RANGES.some(
    (range) => address >= range.start && address <= range.end
  )
}

export const normalizeTransferSecret = (text: string) => {
  const value = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
  return value.length === 6 &&
    Array.from(value).every((char) => ALPHABET.includes(char))
    ? value
    : null
}

export const formatTransferCode = (input: {
  host: string
  port: number
  secret: string
}) => {
  const secret = normalizeTransferSecret(input.secret)
  if (
    !isPrivateIpv4(input.host) ||
    !Number.isInteger(input.port) ||
    input.port < 1024 ||
    input.port > 65535 ||
    !secret
  )
    throw new RangeError('Invalid transfer code fields')
  const parts = input.host.split('.').map(Number)
  const bytes = [...parts, Math.floor(input.port / 256), input.port % 256]
  const bits = [
    ...bytes.flatMap((byte) =>
      Array.from({ length: 8 }, (_, index) => (byte >> (7 - index)) & 1)
    ),
    0,
    0,
    ...Array.from(secret).flatMap((char) =>
      Array.from(
        { length: 5 },
        (_, index) => (ALPHABET.indexOf(char) >> (4 - index)) & 1
      )
    ),
  ]
  const encoded = Array.from(
    { length: 16 },
    (_, index) =>
      ALPHABET[
        bits
          .slice(index * 5, index * 5 + 5)
          .reduce((value, bit) => value * 2 + bit, 0)
      ]
  ).join('')
  return encoded.match(/.{4}/g)!.join('-')
}

export const parseTransferCode = (text: string) => {
  const normalized = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
  if (
    normalized.length !== 16 ||
    Array.from(normalized).some((char) => !ALPHABET.includes(char))
  )
    return null
  const bits = Array.from(normalized).flatMap((char) =>
    Array.from(
      { length: 5 },
      (_, index) => (ALPHABET.indexOf(char) >> (4 - index)) & 1
    )
  )
  if (bits.slice(48, 50).some(Boolean)) return null
  const value = (start: number, length: number) =>
    bits
      .slice(start, start + length)
      .reduce((number, bit) => number * 2 + bit, 0)
  const host = [0, 8, 16, 24].map((start) => value(start, 8)).join('.')
  const port = value(32, 16)
  if (!isPrivateIpv4(host) || port < 1024) return null
  return { host, port, secret: normalized.slice(10) }
}

export const transferSecret = (random: Uint8Array) => {
  if (random.length < 4)
    throw new RangeError('At least four random bytes are required')
  const value =
    (random[0]! * 0x1000000 +
      random[1]! * 0x10000 +
      random[2]! * 0x100 +
      random[3]!) >>>
    2
  return Array.from(
    { length: 6 },
    (_, index) => ALPHABET[(value >>> (25 - index * 5)) & 31]
  ).join('')
}

export const transferToken = (random: Uint8Array) => {
  if (random.length !== 32)
    throw new RangeError('Exactly 32 random bytes are required')
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  let result = ''
  for (let index = 0; index < random.length; index += 3) {
    const a = random[index]!
    const b = random[index + 1] ?? 0
    const c = random[index + 2] ?? 0
    result += alphabet[a >> 2]! + alphabet[((a & 3) << 4) | (b >> 4)]!
    if (index + 1 < random.length)
      result += alphabet[((b & 15) << 2) | (c >> 6)]!
    if (index + 2 < random.length) result += alphabet[c & 63]!
  }
  return result
}
