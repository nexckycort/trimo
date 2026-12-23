import { expect, test } from 'bun:test'
import { causeFingerprint, errorSummary, rootCause } from './error-causes'

const frames = new Error(
  'Video frame processing error → Caused by: HDR input is not supported. → Thrown at: java.lang.IllegalStateException a22.b(SourceFile:12) < c.d(SourceFile:3)'
)

const codec = (session: string, code: string) =>
  new Error(
    `Codec exception: CodecInfo{type=AudioDecoder, configurationFormat={log-session-id=${session}}} → Caused by: Error ${code}`
  )

test('the user sees the first message without the technical causes', () => {
  expect(errorSummary(frames)).toBe('Video frame processing error')
})

test('the root cause is the last one in the chain', () => {
  expect(rootCause(frames)).toBe('HDR input is not supported.')
  expect(rootCause(new Error('No space left'))).toBeNull()
})

test('a cause that carries a whole shader is cut to its first line', () => {
  expect(
    rootCause(
      new Error(
        'Failed → Caused by: ERROR: 0:35: not supported\n#version 300 es'
      )
    )
  ).toBe('ERROR: 0:35: not supported')
})

test('failures with different causes get different fingerprints', () => {
  expect(causeFingerprint('export', frames)).not.toBe(
    causeFingerprint(
      'export',
      new Error('Video frame processing error → Caused by: glError 1285')
    )
  )
})

test('the native trace, which changes on every build, does not split a failure', () => {
  expect(causeFingerprint('export', frames)).toBe(
    causeFingerprint(
      'export',
      new Error(
        'Video frame processing error → Caused by: HDR input is not supported. → Thrown at: java.lang.IllegalStateException b7.f(SourceFile:9)'
      )
    )
  )
})

test('session ids and numbers do not split the same failure', () => {
  expect(causeFingerprint('export', codec('HJ5gg', '0x80001001'))).toBe(
    causeFingerprint('export', codec('lPxrX', '0x80001002'))
  )
})
