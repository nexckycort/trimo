import { expect, test } from 'bun:test'
import { withoutUserContent, withoutUserContentIn } from './crash-privacy'

test('a path loses the folders and the file name, whatever it contains', () => {
  expect(
    withoutUserContent(
      '/storage/emulated/0/Movies/Ana, boda (1).mp4: open failed: ENOENT (No such file or directory)'
    )
  ).toBe('<uri>: open failed: ENOENT (No such file or directory)')
  expect(
    withoutUserContent('Cannot read /var/mobile/Containers/Data/mi video.mov')
  ).toBe('Cannot read <uri>')
})

test('a URI is hidden', () => {
  expect(
    withoutUserContent(
      'No content provider: content://com.android.externalstorage.documents/document/primary%3AAna.mp4'
    )
  ).toBe('No content provider: <uri>')
})

test('quoted text, which can come from the project, is hidden', () => {
  expect(withoutUserContent('For input string: "Feliz cumple Ana"')).toBe(
    'For input string: "<text>"'
  )
})

test('technical messages stay as they are', () => {
  const messages = [
    "Attempt to invoke virtual method 'int java.lang.String.length()' on a null object reference",
    '-[__NSCFString count]: unrecognized selector sent to instance 0x1',
    'Panic (src/track.rs:42)',
    'Native crash at libhermes.so+0x5f2035 (abort+0x8)',
  ]
  expect(messages.map(withoutUserContent)).toEqual(messages)
})

test('the crash reaches Nexo clean, with its type, stack and tags', () => {
  const sent: unknown[][] = []
  const crash = new Error('/data/user/0/app/files/Ana.mp4: open failed')
  crash.name = 'java.io.FileNotFoundException'
  crash.stack = 'java.io.FileNotFoundException\nat a.b(SourceFile:1)'
  withoutUserContentIn({
    captureException: (error, details) => sent.push([error, details]),
  }).captureException(crash, {
    fatal: true,
    fingerprint: 'native:java.io.FileNotFoundException:/data/user/0/Ana.mp4',
    tags: { mechanism: 'native' },
  })
  expect(sent).toEqual([
    [
      crash,
      {
        fatal: true,
        fingerprint: 'native:java.io.FileNotFoundException:<uri>',
        tags: { mechanism: 'native' },
      },
    ],
  ])
  expect(crash.message).toBe('<uri>: open failed')
  expect(crash.name).toBe('java.io.FileNotFoundException')
  expect(crash.stack).toContain('at a.b(SourceFile:1)')
})
