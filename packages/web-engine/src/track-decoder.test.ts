import { expect, spyOn, test } from 'bun:test'
import { EncodedPacket } from 'mediabunny'
import { hevcDecoderClass, registerHevc } from './hevc.ts'
import { TrackDecoder } from './track-decoder.ts'

test('a seek while HEVC starts discards the previous span and keeps the decoder warm', async () => {
  await registerHevc()
  const Decoder = hevcDecoderClass()!
  const boot = Promise.withResolvers<void>()
  using init = spyOn(Decoder.prototype, 'init').mockReturnValue(boot.promise)
  using decode = spyOn(Decoder.prototype, 'decode').mockResolvedValue(undefined)
  using discard = spyOn(Decoder.prototype, 'discard').mockResolvedValue(
    undefined
  )
  const decoder = new TrackDecoder('hevc', {
    onFrame: (frame) => frame.close(),
    onError: (error) => {
      throw error
    },
    onWake: () => {},
  })
  const config = { codec: 'hvc1.1.6.L93.B0' }
  await decoder.configure(config)
  expect(decoder.state).toBe('configuring')
  decoder.decode(new EncodedPacket(Uint8Array.of(0), 'key', 0, 1))
  decoder.reset()
  await decoder.configure(config)
  expect(decoder.state).toBe('configuring')
  const next = new EncodedPacket(Uint8Array.of(1), 'key', 1, 1)
  decoder.decode(next)
  boot.resolve()
  await decoder.flush()
  expect(decoder.state).toBe('configured')
  expect(discard).toHaveBeenCalledTimes(1)
  expect(decode).toHaveBeenCalledTimes(1)
  expect(decode).toHaveBeenCalledWith(next)
  expect(init).toHaveBeenCalledTimes(1)
  decoder.close()
})
