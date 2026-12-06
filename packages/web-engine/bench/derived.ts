import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  EncodedPacketSink,
  Input,
  type InputAudioTrack,
  VideoSampleSink,
} from 'mediabunny'
import { createCutoutMatte } from '../src/cutout/index.ts'
import { createReversedMedia } from '../src/reverse/index.ts'
import { checkCutoutEffect } from './cutout-effect.ts'

const assetId = 'person'
const inUs = 47_000
const outUs = 1_347_000

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

const near = (actual: number, expected: number) =>
  Math.abs(actual - expected) <= 9

const describeVideo = async (blob: Blob) => {
  using input = new Input({
    source: new BlobSource(blob),
    formats: ALL_FORMATS,
  })
  const track = await input.getPrimaryVideoTrack()
  check(track, 'Expected a video track')
  const packets = new EncodedPacketSink(track)
  const decodeTimes: number[] = []
  const keyframes: number[] = []
  for await (const packet of packets.packets()) {
    if (packet.type === 'key') keyframes.push(decodeTimes.length)
    decodeTimes.push(packet.microsecondTimestamp)
  }
  const canvas = new OffscreenCanvas(24, 16)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const frames: { timeUs: number; pixels: Uint8ClampedArray }[] = []
  for await (const frame of new VideoSampleSink(track).samples()) {
    using sample = frame
    sample.draw(context, 0, 0, canvas.width, canvas.height)
    frames.push({
      timeUs: sample.microsecondTimestamp,
      pixels: context.getImageData(0, 0, canvas.width, canvas.height).data,
    })
  }
  const audio = await input.getPrimaryAudioTrack()
  return {
    frames,
    keyframes,
    decodeTimes,
    width: track.displayWidth,
    height: track.displayHeight,
    rotation: track.rotation,
    durationUs: Math.round((await track.computeDuration()) * 1_000_000),
    audioCodec: audio?.codec ?? null,
    audio: audio
      ? [
          await audioEnergy(audio, 0.56, 0.73),
          await audioEnergy(audio, 0.03, 0.28),
        ]
      : null,
  }
}

const audioEnergy = async (
  track: InputAudioTrack,
  from: number,
  to: number,
  channel = 0
) => {
  let sum = 0
  let count = 0
  for await (const sample of new AudioSampleSink(track).samples(
    from - 0.08,
    to
  )) {
    using chunk = sample
    const data = new Float32Array(chunk.numberOfFrames)
    chunk.copyTo(data, { planeIndex: channel, format: 'f32-planar' })
    for (let index = 0; index < data.length; index++) {
      const time = chunk.timestamp + index / chunk.sampleRate
      if (time < from || time >= to) continue
      sum += data[index]! ** 2
      count++
    }
  }
  return sum / count
}

const read = async (name: string) => {
  const root = await navigator.storage.getDirectory()
  const media = await root.getDirectoryHandle('media')
  return (await media.getFileHandle(name)).getFile()
}

const run = async () => {
  check(crossOriginIsolated, 'Expected COOP/COEP for the derived media workers')
  const source = await (await fetch('/person.mp4')).blob()
  const photo = await (await fetch('/portrait.jpg')).blob()
  const original = await describeVideo(source)
  const starts = original.frames.map((frame) => frame.timeUs)
  const selected = original.frames.filter(
    (frame, index) =>
      frame.timeUs < outUs && (starts[index + 1] ?? Infinity) > inUs
  )
  const options = { assetId, source, inUs, outUs }
  const start = performance.now()
  const matteAsset = await createCutoutMatte({
    ...options,
    kind: 'video',
    source: new Blob(),
    proxy: source,
  })
  const matteMs = performance.now() - start
  const reverseStart = performance.now()
  const reverseAsset = await createReversedMedia(options)
  const reverseMs = performance.now() - reverseStart
  const photoStart = performance.now()
  const photoAsset = await createCutoutMatte({
    assetId,
    source: photo,
    kind: 'image',
    inUs: 0,
    outUs: 0,
  })
  const photoMs = performance.now() - photoStart
  const photoFile = await read(photoAsset.uri.slice(6))
  const header = new Uint8Array(await photoFile.slice(0, 26).arrayBuffer())
  check(header[25] === 0, 'Expected a single-channel grayscale PNG')
  const bitmap = await createImageBitmap(photoFile)
  check(
    bitmap.width === photoAsset.width && bitmap.height === photoAsset.height,
    'Expected a decodable matte photo'
  )
  bitmap.close()

  const matteFile = await read(matteAsset.uri.slice(6))
  const matte = await describeVideo(matteFile)
  const reverse = await describeVideo(await read(reverseAsset.uri.slice(6)))
  check(
    Math.max(matte.width, matte.height) === 360,
    'Unexpected matte dimensions'
  )
  check(matte.audio === null, 'Expected a silent matte')
  const levels = Array.from(matte.frames[0]!.pixels).filter(
    (_, index) => index % 4 === 0
  )
  check(
    Math.min(...levels) < 32 && Math.max(...levels) > 223,
    `Unexpected matte range: ${Math.min(...levels)}–${Math.max(...levels)}`
  )
  for (const output of [matte, reverse]) {
    check(
      output.frames.length === selected.length,
      `Frame count: ${output.frames.length} vs ${selected.length}`
    )
    check(
      output.keyframes.join() ===
        [0, 8, 16, 24, 32].filter((i) => i < selected.length).join(),
      `Unexpected GOPs: ${output.keyframes.join()}`
    )
    check(
      output.frames.every(
        (frame, index) => frame.timeUs === output.decodeTimes[index]
      ),
      'Unexpected B-frame reordering'
    )
  }

  check(
    matte.frames.every((frame, index) =>
      near(frame.timeUs, Math.max(0, selected[index]!.timeUs - inUs))
    ),
    `Unexpected matte timestamps: ${matte.frames.map((frame) => frame.timeUs).join()}`
  )
  const expectedReverse = selected.slice().reverse()
  check(
    reverse.frames.every((frame, index) =>
      near(frame.timeUs, outUs - (expectedReverse[index - 1]?.timeUs ?? outUs))
    ),
    `Unexpected reverse timestamps: ${reverse.frames.map((frame) => frame.timeUs).join()}`
  )
  check(
    near(reverse.durationUs, outUs - inUs),
    `Unexpected reverse duration: ${reverse.durationUs}`
  )
  check(
    near(matte.durationUs, outUs - inUs),
    `Unexpected matte duration: ${matte.durationUs}`
  )
  check(
    reverse.frames.every((frame, index) => {
      const expected = expectedReverse[index]!.pixels
      return (
        frame.pixels.reduce(
          (sum, value, channel) => sum + Math.abs(value - expected[channel]!),
          0
        ) /
          expected.length <
        7
      )
    }),
    'Reversed frames do not match the source in reverse order'
  )
  check(
    reverse.audio && reverse.audio[0]! < 0.0005 && reverse.audio[1]! > 0.01,
    `Unexpected reverse audio: ${JSON.stringify(reverse.audio)}`
  )

  const abort = new AbortController()
  const cancelled = await createReversedMedia({
    ...options,
    assetId: 'cancelled',
    signal: abort.signal,
    onProgress: (value) => {
      if (value > 0) abort.abort()
    },
  }).catch((error: unknown) => error)
  check(
    cancelled instanceof DOMException && cancelled.name === 'AbortError',
    `Expected AbortError, received ${String(cancelled)}`
  )
  const cutoutAbort = new AbortController()
  const reason = new Error('Cancel the video matte')
  const cancelledCutout = await createCutoutMatte({
    ...options,
    assetId: 'cancelled-matte',
    kind: 'video',
    signal: cutoutAbort.signal,
    onProgress: (value) => {
      if (value > 0) cutoutAbort.abort(reason)
    },
  }).catch((error: unknown) => error)
  check(cancelledCutout === reason, 'The matte job lost the abort reason')
  const root = await navigator.storage.getDirectory()
  const media = await root.getDirectoryHandle('media')
  check(
    (await Array.fromAsync(media.keys())).length === 3,
    'Cancelled job left an OPFS file'
  )
  check(
    (await createReversedMedia({ ...options, source: new Blob() })).uri ===
      reverseAsset.uri,
    'Completed media was not reused'
  )

  await checkCutoutEffect(matteFile, photoFile)
  return {
    matteMs,
    reverseMs,
    photoMs,
    frames: selected.length,
    durationUs: outUs - inUs,
    reverseAudioCodec: reverse.audioCodec,
    fullHd: await measureFullHd(),
  }
}

const measureFullHd = async () => {
  const source = await (await fetch('/person-portrait-long.mp4')).blob()
  using input = new Input({
    source: new BlobSource(source),
    formats: ALL_FORMATS,
  })
  const track = await input.getPrimaryVideoTrack()
  check(track && track.rotation === 270, 'Expected portrait rotation metadata')
  const endUs = Math.round((await track.computeDuration()) * 1_000_000)
  check(endUs >= 599_900_000, 'Expected a 10-minute source video')
  const range = {
    assetId: 'person-1080',
    source,
    inUs: endUs - 10_000_000,
    outUs: endUs,
  }
  const reverseStart = performance.now()
  const reversed = await createReversedMedia(range)
  const reverseMs = performance.now() - reverseStart
  const matteStart = performance.now()
  const matte = await createCutoutMatte({ ...range, kind: 'video' })
  const matteMs = performance.now() - matteStart
  const reverseFile = await read(reversed.uri.slice(6))
  const outputs = [
    await describeVideo(reverseFile),
    await describeVideo(await read(matte.uri.slice(6))),
  ]
  for (const output of outputs)
    check(
      output.frames.length === 300 &&
        output.rotation === 0 &&
        output.height > output.width,
      `Unexpected upright frames: ${output.width}×${output.height}, ${output.rotation}°, ${output.frames.length} frames`
    )
  await checkReversedStereo(reverseFile)
  const firstFrame = await createCutoutMatte({
    ...range,
    kind: 'video',
    inUs: range.inUs + 1,
    outUs: range.inUs + 20_000,
  })
  const reference = await describeVideo(await read(firstFrame.uri.slice(6)))
  const actual = outputs[1]!.frames[0]!.pixels
  const expected = reference.frames[0]!.pixels
  const difference =
    actual.reduce(
      (sum, value, index) => sum + Math.abs(value - expected[index]!),
      0
    ) / actual.length
  check(
    difference < 5,
    `Matte used the previous frame at the trim start: ${difference}`
  )
  return {
    reverseMs,
    matteMs,
    reverseSize: `${outputs[0]!.width}x${outputs[0]!.height}`,
    matteSize: `${outputs[1]!.width}x${outputs[1]!.height}`,
  }
}

const checkReversedStereo = async (file: File) => {
  using input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  })
  const track = await input.getPrimaryAudioTrack()
  check(track?.numberOfChannels === 2, 'Expected two reversed audio channels')
  const windows = [
    { from: 0.96, to: 0.99, channel: 0 },
    { from: 1.01, to: 1.04, channel: 0 },
    { from: 8.96, to: 8.99, channel: 1 },
    { from: 9.01, to: 9.04, channel: 1 },
  ]
  for (const window of windows) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Check the stereo windows one at a time.
    const loud = await audioEnergy(
      track,
      window.from,
      window.to,
      window.channel
    )
    // oxlint-disable-next-line eslint/no-await-in-loop -- Decode one channel window at a time.
    const silent = await audioEnergy(
      track,
      window.from,
      window.to,
      1 - window.channel
    )
    check(
      loud > 0.02 && silent < 0.0005,
      `Unexpected stereo audio at ${window.from} s: ${loud}, ${silent}`
    )
  }
}

Object.assign(window, { runDerivedBenchmark: run })
