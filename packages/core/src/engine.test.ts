import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import { reverseClip } from './clip-timing.ts'
import { setClipEffect, setClipEffectIntensity } from './effects.ts'
import { ENGINE_SCHEMA_VERSION, toEngineTimeline } from './engine.ts'
import {
  audioAsset,
  imageAsset,
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe, setTransformAt } from './keyframes.ts'
import { NEUTRAL_ADJUSTMENTS } from './look.ts'
import { addOverlay } from './overlays.ts'
import { CLIP_FRAMING } from './project.ts'
import { setClipStabilization } from './stabilize.ts'

const segmentLook = {
  adjust: NEUTRAL_ADJUSTMENTS,
  lut: null,
  mask: null,
  transition: null,
}

const overlayLook = {
  adjust: NEUTRAL_ADJUSTMENTS,
  chroma: null,
  mask: null,
  blend: 'normal' as const,
  cutout: null,
  run: null,
}

const filterSegment = (id: string, startUs: number, endUs: number) => ({
  id,
  startUs,
  endUs,
  kind: 'mono' as const,
  intensity: 1,
})

const noCleanup = { noiseReduction: 0, enhanceVoice: false, duck: null }

describe('toEngineTimeline', () => {
  test('flattens clips into positioned segments', () => {
    const timeline = toEngineTimeline(
      projectWith(videoAsset('a', 1_000_000), videoAsset('b', 2_000_000))
    )

    expect(timeline.schemaVersion).toBe(16)
    expect(timeline.durationUs).toBe(3_000_000)
    expect(timeline.segments).toEqual([
      {
        clipId: 'clip-a',
        uri: 'file:///media/a.mp4',
        kind: 'video',
        startUs: 0,
        inUs: 0,
        outUs: 1_000_000,
        sourceDurationUs: 1_000_000,
        volume: 1,
        noiseReduction: 0,
        enhanceVoice: false,
        filter: null,
        effect: null,
        stabilize: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        ...segmentLook,
        width: 1920,
        height: 1080,
        ...CLIP_FRAMING,
      },
      {
        clipId: 'clip-b',
        uri: 'file:///media/b.mp4',
        kind: 'video',
        startUs: 1_000_000,
        inUs: 0,
        outUs: 2_000_000,
        sourceDurationUs: 2_000_000,
        volume: 1,
        noiseReduction: 0,
        enhanceVoice: false,
        filter: null,
        effect: null,
        stabilize: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        ...segmentLook,
        width: 1920,
        height: 1080,
        ...CLIP_FRAMING,
      },
    ])
  })

  test('an empty project has no duration', () => {
    expect(toEngineTimeline(projectWith()).durationUs).toBe(0)
  })

  test('plays proxies when they exist', () => {
    const timeline = toEngineTimeline(
      projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000)),
      { a: 'file:///proxies/a.mp4' }
    )

    expect(timeline.segments.map((segment) => segment.uri)).toEqual([
      'file:///proxies/a.mp4',
      'file:///media/b.mp4',
    ])
  })

  test('texts past the end of the video extend the project', () => {
    const project = {
      ...projectWith(videoAsset('a', 2_000_000)),
      texts: [
        textOverlay('inside', 0, 1_000_000),
        textOverlay('overflowing', 1_500_000, 4_000_000),
        textOverlay('after', 2_500_000, 3_000_000),
      ],
    }

    const timeline = toEngineTimeline(project)

    expect(timeline.durationUs).toBe(4_000_000)
    expect(timeline.texts.map((text) => [text.id, text.endUs])).toEqual([
      ['inside', 1_000_000],
      ['overflowing', 4_000_000],
      ['after', 3_000_000],
    ])
  })

  test('the project lasts as long as its longest track', () => {
    const base = projectWith(videoAsset('a', 2_000_000))
    const project = {
      ...base,
      assets: {
        ...base.assets,
        song: audioAsset('song', 10_000_000),
        photo: imageAsset('photo'),
      },
      audioClips: [
        {
          id: 'music',
          assetId: 'song',
          startUs: 1_000_000,
          inUs: 0,
          outUs: 6_000_000,
          volume: 1,
          fadeInUs: 0,
          fadeOutUs: 0,
          track: 0,
        },
      ],
      overlays: [overlayOn('photo', 'photo', 3_000_000, 5_000_000)],
      texts: [textOverlay('title', 0, 5_000_000)],
    }

    expect(toEngineTimeline(project).durationUs).toBe(8_000_000)
    expect(toEngineTimeline({ ...project, overlays: [] }).durationUs).toBe(
      7_000_000
    )
  })

  test('audio without a main track has no duration', () => {
    const project = addAudioClip(
      projectWith(),
      audioAsset('song', 3_000_000),
      'music',
      0
    )

    expect(toEngineTimeline(project)).toMatchObject({
      durationUs: 0,
      audio: [],
    })
  })

  test('filter segments are cut at the end of the project and skip zero intensity', () => {
    const project = {
      ...projectWith(videoAsset('a', 2_000_000)),
      filters: [
        filterSegment('inside', 0, 1_000_000),
        filterSegment('overflowing', 1_500_000, 4_000_000),
        filterSegment('after', 2_500_000, 3_000_000),
        { ...filterSegment('off', 0, 1_000_000), intensity: 0 },
      ],
    }

    expect(toEngineTimeline(project).filters).toEqual([
      filterSegment('inside', 0, 1_000_000),
      filterSegment('overflowing', 1_500_000, 2_000_000),
    ])
    expect(toEngineTimeline(projectWith()).filters).toEqual([])
  })

  test('segments carry their effect and skip it at zero intensity', () => {
    const project = setClipEffectIntensity(
      setClipEffect(
        setClipEffect(
          projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000)),
          'clip-a',
          'shake'
        ),
        'clip-b',
        'vhs'
      ),
      'clip-b',
      0
    )

    expect(toEngineTimeline(project).segments.map((s) => s.effect)).toEqual([
      { kind: 'shake', intensity: 0.7 },
      null,
    ])
  })

  test('a stabilized segment points at its stabilization file once it exists', () => {
    const project = setClipStabilization(
      setClipStabilization(
        projectWith(
          videoAsset('a', 1_000_000),
          videoAsset('b', 1_000_000),
          imageAsset('photo')
        ),
        'clip-a',
        0.6
      ),
      'clip-b',
      1
    )
    const uris = { 'a.stab3-60': 'file:///proxies/a.stab3-60.json' }

    expect(
      toEngineTimeline(project, {}, uris).segments.map((s) => s.stabilize)
    ).toEqual([{ uri: 'file:///proxies/a.stab3-60.json' }, null, null])
    expect(
      toEngineTimeline(project).segments.every((s) => s.stabilize === null)
    ).toBe(true)
  })

  test('a reversed segment is stabilized with the file of its reversed media', () => {
    const project = reverseClip(
      setClipStabilization(
        projectWith(videoAsset('a', 1_000_000)),
        'clip-a',
        1
      ),
      'clip-a',
      videoAsset('a-reversed', 1_000_000),
      { inUs: 0, outUs: 1_000_000 }
    )
    const uris = {
      'a.stab3-100': 'file:///proxies/a.stab3-100.json',
      'a-reversed.stab3-100': 'file:///proxies/a-reversed.stab3-100.json',
    }

    expect(toEngineTimeline(project, {}, uris).segments[0]?.stabilize).toEqual({
      uri: 'file:///proxies/a-reversed.stab3-100.json',
    })
  })

  test('every text carries its styled spans, empty when it has none', () => {
    const spans = [{ start: 0, end: 2, color: '#ffd60a' }]
    const project = {
      ...projectWith(videoAsset('a', 2_000_000)),
      texts: [
        textOverlay('plain', 0, 1_000_000),
        { ...textOverlay('styled', 0, 1_000_000), spans },
      ],
    }

    expect(toEngineTimeline(project).texts.map((text) => text.spans)).toEqual([
      [],
      spans,
    ])
  })

  test('a muted main track silences its segments but not the other lanes', () => {
    const base = projectWith(videoAsset('a', 2_000_000))
    const project = {
      ...addAudioClip(base, audioAsset('song', 1_000_000), 'music', 0),
      clips: base.clips.map((clip) => ({ ...clip, volume: 0.5 })),
      mainTrackMuted: true,
    }
    const timeline = toEngineTimeline(project)

    expect(timeline.segments.map((segment) => segment.volume)).toEqual([0])
    expect(timeline.audio.map((clip) => clip.volume)).toEqual([1])
    expect(
      toEngineTimeline({ ...project, mainTrackMuted: false }).segments.map(
        (segment) => segment.volume
      )
    ).toEqual([0.5])
  })

  test('audio clips resolve their asset and play past the video', () => {
    const base = projectWith(videoAsset('a', 2_000_000))
    const song = audioAsset('song', 10_000_000)
    const project = {
      ...base,
      assets: { ...base.assets, song },
      audioClips: [
        {
          id: 'music',
          assetId: 'song',
          startUs: 500_000,
          inUs: 1_000_000,
          outUs: 10_000_000,
          volume: 0.5,
          fadeInUs: 0,
          fadeOutUs: 0,
          track: 0,
        },
        {
          id: 'late',
          assetId: 'song',
          startUs: 2_000_000,
          inUs: 0,
          outUs: 1_000_000,
          volume: 1,
          fadeInUs: 0,
          fadeOutUs: 0,
          track: 0,
        },
      ],
    }

    expect(toEngineTimeline(project).audio).toEqual([
      {
        id: 'music',
        uri: 'file:///media/song.m4a',
        startUs: 500_000,
        inUs: 1_000_000,
        outUs: 10_000_000,
        sourceDurationUs: 10_000_000,
        volume: 0.5,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        ...noCleanup,
      },
      {
        id: 'late',
        uri: 'file:///media/song.m4a',
        startUs: 2_000_000,
        inUs: 0,
        outUs: 1_000_000,
        sourceDurationUs: 10_000_000,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        ...noCleanup,
      },
    ])
  })

  test('overlays resolve their asset, prefer the proxy and play past the video', () => {
    const base = projectWith(videoAsset('a', 2_000_000))
    const project = {
      ...base,
      assets: {
        ...base.assets,
        pip: videoAsset('pip', 5_000_000),
        photo: imageAsset('photo'),
      },
      overlays: [
        overlayOn('video', 'pip', 500_000, 5_000_000),
        overlayOn('photo', 'photo', 0, 1_000_000),
        overlayOn('late', 'photo', 2_000_000, 1_000_000),
        overlayOn('missing', 'gone', 0, 1_000_000),
      ],
    }

    expect(
      toEngineTimeline(project, { pip: 'file:///proxies/pip.mp4' }).overlays
    ).toEqual([
      {
        id: 'video',
        uri: 'file:///proxies/pip.mp4',
        kind: 'video',
        startUs: 500_000,
        inUs: 0,
        outUs: 5_000_000,
        sourceDurationUs: 5_000_000,
        width: 1920,
        height: 1080,
        transform: { x: 0.5, y: 0.5, scale: 0.5, rotation: 0, opacity: 1 },
        keyframes: [],
        volume: 1,
        ...overlayLook,
      },
      {
        id: 'photo',
        uri: 'file:///media/photo.jpg',
        kind: 'image',
        startUs: 0,
        inUs: 0,
        outUs: 1_000_000,
        sourceDurationUs: 0,
        width: 1080,
        height: 1920,
        transform: { x: 0.5, y: 0.5, scale: 0.5, rotation: 0, opacity: 1 },
        keyframes: [],
        volume: 1,
        ...overlayLook,
      },
      {
        id: 'late',
        uri: 'file:///media/photo.jpg',
        kind: 'image',
        startUs: 2_000_000,
        inUs: 0,
        outUs: 1_000_000,
        sourceDurationUs: 0,
        width: 1080,
        height: 1920,
        transform: { x: 0.5, y: 0.5, scale: 0.5, rotation: 0, opacity: 1 },
        keyframes: [],
        volume: 1,
        ...overlayLook,
      },
    ])
  })

  test('sends overlay and text keyframes with their offsets', () => {
    const base = addOverlay(
      projectWith(videoAsset('a', 5_000_000)),
      imageAsset('photo'),
      'o1',
      1_000_000
    )
    const keyed = setTransformAt(
      addKeyframe(base, { kind: 'overlay', id: 'o1' }, 1_000_000),
      'o1',
      2_000_000,
      { x: 0.8 }
    )
    const project = addKeyframe(
      { ...keyed, texts: [textOverlay('t1', 0, 2_000_000)] },
      { kind: 'text', id: 't1' },
      500_000
    )

    const timeline = toEngineTimeline(project)

    expect(timeline.overlays[0]?.keyframes.map((key) => key.offsetUs)).toEqual([
      0, 1_000_000,
    ])
    expect(timeline.texts[0]?.keyframes).toEqual([
      { offsetUs: 500_000, x: 0.5, y: 0.5, size: 0.06, easing: 'linear' },
    ])
  })
})

test('removing unplayable media does not retarget its incoming transition', () => {
  const project = projectWith(
    videoAsset('a', 1_000_000),
    videoAsset('b', 1_000_000),
    videoAsset('c', 1_000_000)
  )
  const timeline = toEngineTimeline({
    ...project,
    assets: { a: videoAsset('a', 1_000_000), c: videoAsset('c', 1_000_000) },
    clips: project.clips.map((clip) =>
      clip.assetId === 'a'
        ? { ...clip, transition: { kind: 'dissolve', durationUs: 300_000 } }
        : clip
    ),
  })
  expect(timeline.segments.map((segment) => segment.startUs)).toEqual([
    0, 1_000_000,
  ])
  expect(timeline.segments[0]?.transition).toBeNull()
  expect(timeline.durationUs).toBe(2_000_000)
})

test('unplayable lane tails do not extend composition duration', () => {
  const project = projectWith(videoAsset('a', 1_000_000))
  const sound = audioAsset('sound', 500_000)
  const timeline = toEngineTimeline({
    ...project,
    assets: { ...project.assets, sound, photo: imageAsset('photo') },
    overlays: [overlayOn('missing', 'gone', 10_000_000, 1_000_000)],
    audioClips: [
      {
        id: 'shortened',
        assetId: sound.id,
        startUs: 1_000_000,
        inUs: 0,
        outUs: 4_000_000,
        volume: 1,
        track: 0,
        fadeInUs: 0,
        fadeOutUs: 0,
      },
      {
        id: 'image-audio',
        assetId: 'photo',
        startUs: 8_000_000,
        inUs: 0,
        outUs: 1_000_000,
        volume: 1,
        track: 0,
        fadeInUs: 0,
        fadeOutUs: 0,
      },
    ],
  })
  expect(timeline.durationUs).toBe(1_500_000)
  expect(timeline.audio.map((clip) => [clip.id, clip.outUs])).toEqual([
    ['shortened', 500_000],
  ])
  expect(timeline.overlays).toEqual([])
})

test('native timeline readers use the shared schema version', async () => {
  const [swift, kotlin] = await Promise.all([
    Bun.file(
      new URL(
        '../../../apps/mobile/modules/trimo-engine/ios/TimelineComposition.swift',
        import.meta.url
      )
    ).text(),
    Bun.file(
      new URL(
        '../../../apps/mobile/modules/trimo-engine/android/src/main/java/expo/modules/trimoengine/EngineTimeline.kt',
        import.meta.url
      )
    ).text(),
  ])
  expect(Number(swift.match(/static let schemaVersion = (\d+)/)?.[1])).toBe(
    ENGINE_SCHEMA_VERSION
  )
  expect(Number(kotlin.match(/const val SCHEMA_VERSION = (\d+)/)?.[1])).toBe(
    ENGINE_SCHEMA_VERSION
  )
})
