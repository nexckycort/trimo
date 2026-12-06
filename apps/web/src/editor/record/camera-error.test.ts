import { describe, expect, test } from 'bun:test'
import { cameraProblem, nextCamera } from './camera-error'

describe('camera errors', () => {
  test('tell a blocked permission from a missing or busy camera', () => {
    expect(cameraProblem(new DOMException('', 'NotAllowedError'))).toBe(
      'denied'
    )
    expect(cameraProblem(new DOMException('', 'NotFoundError'))).toBe('missing')
    expect(cameraProblem(new DOMException('', 'NotReadableError'))).toBe('busy')
    expect(cameraProblem(new Error('boom'))).toBe('busy')
  })
})

describe('nextCamera', () => {
  const cameras = [{ deviceId: 'front' }, { deviceId: 'back' }]

  test('cycles through the cameras', () => {
    expect(nextCamera(cameras, 'front')).toBe('back')
    expect(nextCamera(cameras, 'back')).toBe('front')
    expect(nextCamera(cameras, 'unknown')).toBe('front')
  })

  test('has nothing to switch to with one camera', () => {
    expect(nextCamera(cameras.slice(0, 1), 'front')).toBeNull()
  })
})
