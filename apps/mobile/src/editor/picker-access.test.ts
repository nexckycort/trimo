import { expect, test } from 'bun:test'
import {
  failedPickerUri,
  MissingPickerSource,
  withPickerAccess,
  observeMissingPicker,
  notifyMissingPicker,
} from './picker-access'

const uri =
  'content://media/picker/0/com.android.providers.media.photopicker/media/123'
test('only replace the exact picker source reported by Android', () => {
  const message = 'ERROR_CODE_IO_FILE_NOT_FOUND: File not found for uri: ' + uri
  expect(failedPickerUri(message, [uri])).toBe(uri)
  expect(failedPickerUri(message, [uri + '4'])).toBeUndefined()
  expect(failedPickerUri('codec failure', [uri])).toBeUndefined()
})

test('skip inaccessible proxies and resume after access is restored', async () => {
  let calls = 0
  const build = async () => ++calls
  await expect(
    withPickerAccess(uri, async () => [uri], build)
  ).rejects.toBeInstanceOf(MissingPickerSource)
  expect(calls).toBe(0)
  expect(await withPickerAccess(uri, async () => [], build)).toBe(1)
})

const fail = async () => {
  throw new Error('codec')
}

test('lost access during conversion is distinguished from codec failure', async () => {
  let checks = 0
  await expect(
    withPickerAccess(uri, async () => (++checks === 1 ? [] : [uri]), fail)
  ).rejects.toBeInstanceOf(MissingPickerSource)
  await expect(withPickerAccess(uri, async () => [], fail)).rejects.toThrow(
    'codec'
  )
  const reported: string[] = []
  const stop = observeMissingPicker((value) => reported.push(value))
  notifyMissingPicker(new MissingPickerSource(uri))
  stop()
  notifyMissingPicker(new MissingPickerSource(uri))
  expect(reported).toEqual([uri])
})

test('Photos access lost before or during conversion requests replacement', async () => {
  const photo = 'ph://asset/L0/001'
  let builds = 0
  const verify = async (initiallyMissing: boolean) => {
    let missing = initiallyMissing
    await expect(
      withPickerAccess(
        photo,
        async () => (missing ? [photo] : []),
        async () => {
          builds++
          missing = true
          throw new Error('unsupported URL')
        }
      )
    ).rejects.toBeInstanceOf(MissingPickerSource)
  }
  await Promise.all([verify(true), verify(false)])
  expect(builds).toBe(1)
  expect(
    await withPickerAccess(
      photo,
      async () => [],
      async () => 'ready'
    )
  ).toBe('ready')
})
