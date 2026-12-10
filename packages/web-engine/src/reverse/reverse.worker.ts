import {
  type EncodedPacket,
  EncodedPacketSink,
  VideoSampleSink,
} from 'mediabunny'
import { encodeAvc, fitMedia } from '../derived/avc.ts'
import { mediaJobWorker, openMedia } from '../derived/worker.ts'
import { registerHevc } from '../hevc.ts'
import { reverseAudio, reverseAudioInput } from './audio.ts'
import { keptFromUs, reversedFrames } from './order.ts'

const FRAME_BYTES = 128 * 1024 * 1024

mediaJobWorker(async (job, report, signal) => {
  await registerHevc()
  using input = openMedia(job.source)
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('Reverse source has no video track')
  const audioTrack = await input.getPrimaryAudioTrack()
  const audio = audioTrack
    ? await reverseAudioInput(audioTrack, job, signal)
    : null
  const size = fitMedia(track.displayWidth, track.displayHeight, 1920)
  const maxFrames = Math.max(
    1,
    Math.floor(FRAME_BYTES / (size.width * size.height * 4))
  )
  const buffer = new OffscreenCanvas(size.width, size.height)
  const draw = buffer.getContext('2d', { alpha: false })
  if (!draw) throw new Error('Could not initialize the reverse canvas')
  const sink = new VideoSampleSink(track)
  const packets = new EncodedPacketSink(track)
  const totalUs = job.outUs - job.inUs
  await encodeAvc(
    job.output,
    size,
    Math.max(
      2_000_000,
      Math.round((12_000_000 * size.width * size.height) / (1920 * 1080))
    ),
    audio?.config,
    signal,
    async (context, write, audioTarget) => {
      for (let end = job.outUs; end > job.inUs;) {
        signal.throwIfAborted()
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each GOP starts at the keyframe before the current boundary.
        const key = await packets.getKeyPacket((end - 1) / 1_000_000, {
          verifyKeyPackets: true,
        })
        const start = Math.max(job.inUs, key?.microsecondTimestamp ?? job.inUs)
        const keepFromUs = key
          ? keptFromUs(
              // oxlint-disable-next-line eslint/no-await-in-loop -- Packet metadata decides which frames of this GOP to keep.
              await gopTimestamps(packets, key, signal),
              start,
              end,
              maxFrames
            )
          : -Infinity
        const frames: { image: ImageBitmap; timeUs: number }[] = []
        try {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Hold decoded images from only one window.
          for await (const sample of sink.samples(
            start / 1_000_000,
            end / 1_000_000
          )) {
            using frame = sample
            signal.throwIfAborted()
            if (
              frame.microsecondTimestamp < keepFromUs ||
              (frame.microsecondTimestamp < start && start !== job.inUs)
            )
              continue
            if (frames.length === maxFrames) frames.shift()?.image.close()
            frame.draw(draw, 0, 0, size.width, size.height)
            frames.push({
              image: buffer.transferToImageBitmap(),
              timeUs: frame.microsecondTimestamp,
            })
          }
          for (const entry of reversedFrames(frames, start, end, job.outUs)) {
            signal.throwIfAborted()
            context.drawImage(entry.frame.image, 0, 0)
            entry.frame.image.close()
            // oxlint-disable-next-line eslint/no-await-in-loop -- Frames must enter the encoder in presentation order.
            await write(entry.timestampUs, entry.durationUs)
          }
          end = Math.max(start, frames[0]?.timeUs ?? start)
          report(((audio ? 0.8 : 0.99) * (job.outUs - end)) / totalUs)
        } finally {
          frames.forEach((frame) => frame.image.close())
        }
      }
      if (audio && audioTarget)
        await reverseAudio(audio, audioTarget, job, signal, (value) =>
          report(0.8 + 0.19 * value)
        )
    }
  )
  return size
})

const gopTimestamps = async (
  packets: EncodedPacketSink,
  key: EncodedPacket,
  signal: AbortSignal
) =>
  Array.fromAsync(
    packets.packets(
      key,
      (await packets.getNextKeyPacket(key, { verifyKeyPackets: true })) ??
        undefined,
      { metadataOnly: true }
    ),
    (packet) => {
      signal.throwIfAborted()
      return packet.microsecondTimestamp
    }
  )
