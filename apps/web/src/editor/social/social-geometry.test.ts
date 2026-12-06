import { expect, test } from 'bun:test'
import { socialGeometry } from './social-geometry'

test('social chrome only appears on a portrait canvas', () => {
  expect(socialGeometry('reels', 1920, 1080)).toBeNull()
  expect(socialGeometry('reels', 1080, 1080)).toBeNull()
  expect(socialGeometry('reels', 0, 1920)).toBeNull()
})

test('social platforms keep their mobile insets across preview sizes', () => {
  const tiktok = socialGeometry('tiktok', 1080, 1920)
  expect(tiktok).toMatchObject({
    aspect: 9 / 16,
    railBottom: 18,
    captionBottom: 5,
    avatarOnRail: true,
    avatar: 10,
    railRight: 2.5,
    captionRight: 20,
  })
  expect(socialGeometry('tiktok', 270, 480)).toEqual(tiktok)
  expect(socialGeometry('reels', 1080, 1920)).toMatchObject({
    railBottom: 8,
    captionBottom: 4,
    avatarOnRail: false,
  })
  expect(socialGeometry('shorts', 1080, 1920)).toMatchObject({
    railBottom: 14,
    captionBottom: 6,
  })
})
