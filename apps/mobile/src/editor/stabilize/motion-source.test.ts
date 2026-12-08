import { describe, expect, test } from 'bun:test'
import { analyzesProxy } from './motion-source'

describe('analyzesProxy', () => {
  test('a source the proxy keeps every frame of is analyzed from the proxy', () => {
    expect(analyzesProxy(29.97, 30)).toBe(true)
    expect(analyzesProxy(24, 30)).toBe(true)
  })

  test('a source above the proxy frame rate is analyzed from the original, so every exported frame has a sample', () => {
    expect(analyzesProxy(60, 30)).toBe(false)
    expect(analyzesProxy(59.94, 30)).toBe(false)
  })

  test('an unknown frame rate reads the proxy', () => {
    expect(analyzesProxy(0, 30)).toBe(true)
  })

  test('a platform whose proxies keep the frame rate always reads the proxy', () => {
    expect(analyzesProxy(120, Number.POSITIVE_INFINITY)).toBe(true)
  })
})
