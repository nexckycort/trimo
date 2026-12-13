import { describe, expect, test } from 'bun:test'
import { qualityConstraints, qualityShortfall } from './camera-quality'

test('each quality asks for its own frame size', () => {
  expect(qualityConstraints('1080p')).toEqual({
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  })
  expect(qualityConstraints('720p')).toEqual({
    width: { ideal: 1280 },
    height: { ideal: 720 },
  })
})

describe('qualityShortfall', () => {
  test('is null when the camera gives the size asked for', () => {
    expect(qualityShortfall('1080p', { width: 1920, height: 1080 })).toBeNull()
    expect(qualityShortfall('720p', { width: 1280, height: 720 })).toBeNull()
  })

  test('is null when the camera gives more than asked for', () => {
    expect(qualityShortfall('720p', { width: 1920, height: 1080 })).toBeNull()
  })

  test('names what a weaker camera gives instead', () => {
    expect(qualityShortfall('1080p', { width: 1280, height: 720 })).toBe('720p')
    expect(qualityShortfall('1080p', { width: 640, height: 480 })).toBe('480p')
  })

  test('reads a portrait camera by its short side', () => {
    expect(qualityShortfall('1080p', { width: 720, height: 1280 })).toBe('720p')
  })

  test('is null when the camera reports no size', () => {
    expect(qualityShortfall('1080p', {})).toBeNull()
  })
})
