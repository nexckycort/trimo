import { expect, mock, test } from 'bun:test'

Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { language: 'en', gpu: undefined },
})
Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: { addEventListener: () => undefined, visibilityState: 'visible' },
})
Object.defineProperty(globalThis, 'location', {
  configurable: true,
  value: { pathname: '/' },
})

mock.module('@/editor/stickers/stickers', () => ({
  STICKERS: [{ name: 'star' }],
}))
mock.module('@/editor/text/fonts', () => ({ TEXT_FONTS: [{ id: 'System' }] }))
mock.module('@/i18n/strings', () => ({ language: 'en' }))

const [{ STICKERS }, { TEXT_FONTS }, { commandHandlers }] = await Promise.all([
  import('@/editor/stickers/stickers'),
  import('@/editor/text/fonts'),
  import('./registry'),
])

test('advertises and serves real editor capabilities', async () => {
  expect(Object.keys(commandHandlers)).toContain('capabilities.get')
  const result = await commandHandlers['capabilities.get']()
  expect(result).toMatchObject({
    fonts: TEXT_FONTS.map((font) => font.id),
    stickers: STICKERS.map((sticker) => sticker.name),
    export: null,
    limits: {
      speed: { min: expect.any(Number), max: expect.any(Number) },
      textSize: { min: expect.any(Number), max: expect.any(Number) },
      transitionUs: expect.any(Number),
      audioTracks: expect.any(Number),
    },
  })
})
