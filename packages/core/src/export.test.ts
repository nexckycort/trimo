import { describe, expect, test } from 'bun:test'
import { addAudioClip, setMainTrackMuted } from './audio.ts'
import { reverseClip } from './clip-timing.ts'
import {
  AUDIO_BITRATE,
  defaultExportResolution,
  defaultExportSettings,
  estimateExportBytes,
  EXPORT_QUALITIES,
  exportKind,
  exportSizeBudget,
  exportFrameRates,
  exportResolutions,
  exportVideoBitrate,
  frameRateHint,
  canExportAudioOnly,
  preferredExportSettings,
  projectHasAudio,
  resolutionHint,
  toExportRequest,
} from './export.ts'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import type { Asset } from './project.ts'
import { setClipStabilization } from './stabilize.ts'

const sized = (asset: Asset, width: number, height: number): Asset => ({
  ...asset,
  width,
  height,
})

describe('exportResolutions', () => {
  test('offers sizes up to the largest source, keeping the canvas aspect', () => {
    const resolutions = exportResolutions(
      projectWith(videoAsset('a', 1_000_000))
    )

    expect(
      resolutions.map((resolution) => [
        resolution.label,
        resolution.width,
        resolution.height,
      ])
    ).toEqual([
      ['480p', 854, 480],
      ['720p', 1280, 720],
      ['1080p', 1920, 1080],
    ])
  })

  test('offers 4K when a source is 4K', () => {
    const project = projectWith(
      videoAsset('a', 1_000_000),
      sized(videoAsset('b', 1_000_000), 3840, 2160)
    )

    expect(exportResolutions(project).at(-1)).toMatchObject({
      label: '4K',
      width: 3840,
      height: 2160,
    })
  })

  test('a portrait canvas keeps its short side as the width', () => {
    const base = projectWith(videoAsset('a', 1_000_000))
    const project = { ...base, canvas: { width: 1080, height: 1920, fps: 30 } }

    expect(exportResolutions(project)[0]).toMatchObject({
      width: 480,
      height: 854,
    })
  })

  test('dimensions are always even', () => {
    const base = projectWith(sized(videoAsset('a', 1_000_000), 1000, 1000))
    const project = { ...base, canvas: { width: 1000, height: 1777, fps: 30 } }

    expect(
      exportResolutions(project).every(
        (resolution) =>
          resolution.width % 2 === 0 && resolution.height % 2 === 0
      )
    ).toBe(true)
  })

  test('a small source still offers up to 1080p', () => {
    const project = projectWith(sized(videoAsset('a', 1_000_000), 1280, 720))

    expect(
      exportResolutions(project).map((resolution) => resolution.label)
    ).toEqual(['480p', '720p', '1080p'])
  })

  test('without sources the canvas sets the limit', () => {
    const empty = projectWith()
    const canvas = { ...empty.canvas, width: 3840, height: 2160 }
    expect(exportResolutions({ ...empty, canvas }).at(-1)?.label).toBe('4K')
  })

  test('images count as sources', () => {
    const project = projectWith(sized(imageAsset('a'), 3840, 2160))
    expect(
      exportResolutions({ ...project, canvas: projectWith().canvas }).at(-1)
        ?.label
    ).toBe('4K')
  })
})

describe('defaultExportResolution', () => {
  test('prefers 1080p', () => {
    const project = projectWith(sized(videoAsset('a', 1_000_000), 3840, 2160))

    expect(defaultExportResolution(exportResolutions(project)).label).toBe(
      '1080p'
    )
  })

  test('prefers 1080p for a small source too', () => {
    const project = projectWith(sized(videoAsset('a', 1_000_000), 320, 240))

    expect(defaultExportResolution(exportResolutions(project)).label).toBe(
      '1080p'
    )
  })
})

describe('exportFrameRates', () => {
  test('offers 24 and 30 for regular sources', () => {
    expect(exportFrameRates(projectWith(), 30)).toEqual([24, 30])
  })

  test('offers 60 when a source runs at 50 fps or more', () => {
    expect(exportFrameRates(projectWith(), 50)).toEqual([24, 30, 60])
  })

  test('always offers the canvas frame rate', () => {
    const base = projectWith()
    const project = { ...base, canvas: { ...base.canvas, fps: 25 } }

    expect(exportFrameRates(project, 25)).toEqual([24, 25, 30])
  })
})

describe('defaultExportSettings', () => {
  test('keep the canvas frame rate, H.264 and the recommended quality', () => {
    const project = projectWith(videoAsset('a', 1_000_000))

    expect(defaultExportSettings(project)).toEqual({
      resolution: defaultExportResolution(exportResolutions(project)),
      fps: 30,
      codec: 'h264',
      quality: 'recommended',
      audioOnly: false,
      format: 'video',
      audioContainer: 'm4a',
      loudness: 'off',
      sizeLimitBytes: null,
      subtitles: [],
      gif: { width: 480, fps: 15 },
      watermark: false,
      watermarkPlace: { side: 'right', edge: 'bottom' },
      outro: false,
    })
  })
})

describe('preferredExportSettings', () => {
  const project = projectWith(sized(videoAsset('a', 1_000_000), 3840, 2160))

  test('is the default settings when nothing was chosen', () => {
    expect(preferredExportSettings(project, {}, [24, 30])).toEqual(
      defaultExportSettings(project)
    )
  })

  test('keeps what was chosen last', () => {
    const settings = preferredExportSettings(
      project,
      { shortSide: 2160, fps: 24, codec: 'hevc', quality: 'higher' },
      [24, 30]
    )

    expect(settings.resolution.label).toBe('4K')
    expect(settings).toMatchObject({
      fps: 24,
      codec: 'hevc',
      quality: 'higher',
      audioOnly: false,
    })
  })

  test('steps down to the largest size the project allows', () => {
    const small = projectWith(sized(videoAsset('a', 1_000_000), 1280, 720))

    expect(
      preferredExportSettings(small, { shortSide: 2160 }, [24, 30]).resolution
        .label
    ).toBe('1080p')
  })

  test('uses the smallest size when the chosen one is below every offer', () => {
    expect(
      preferredExportSettings(project, { shortSide: 240 }, [24, 30]).resolution
        .label
    ).toBe('480p')
  })

  test('ignores a frame rate the project does not offer', () => {
    expect(preferredExportSettings(project, { fps: 60 }, [24, 30]).fps).toBe(
      project.canvas.fps
    )
  })
})

describe('exportVideoBitrate', () => {
  const settings = defaultExportSettings(
    projectWith(videoAsset('a', 1_000_000))
  )

  test('the defaults use the resolution bitrate', () => {
    expect(exportVideoBitrate(settings)).toBe(settings.resolution.videoBitrate)
  })

  test('quality scales the bitrate', () => {
    const bitrates = EXPORT_QUALITIES.map((quality) =>
      exportVideoBitrate({ ...settings, quality })
    )

    expect(bitrates).toEqual([6_000_000, 10_000_000, 16_000_000])
  })

  test('HEVC needs less bitrate than H.264', () => {
    expect(exportVideoBitrate({ ...settings, codec: 'hevc' })).toBe(6_000_000)
  })

  test('60 fps needs more bitrate', () => {
    expect(exportVideoBitrate({ ...settings, fps: 60 })).toBe(15_000_000)
  })
})

describe('size limit', () => {
  const project = projectWith(videoAsset('a', 60_000_000))
  const settings = defaultExportSettings(project)

  test('lowers the video bitrate so the file fits the limit', () => {
    const limited = { ...settings, sizeLimitBytes: 10_000_000 }
    const bitrate = exportVideoBitrate(limited, 60_000_000)
    expect(bitrate).toBeLessThan(settings.resolution.videoBitrate)
    expect(estimateExportBytes(project, limited)).toBeLessThanOrEqual(
      10_000_000
    )
    expect(toExportRequest(project, limited).options.videoBitrate).toBe(bitrate)
  })

  test('does not raise the bitrate when the limit is generous', () => {
    const limited = { ...settings, sizeLimitBytes: 500_000_000 }
    expect(exportVideoBitrate(limited, 60_000_000)).toBe(
      settings.resolution.videoBitrate
    )
  })

  test('uses the range length rather than the project length', () => {
    const limited = { ...settings, sizeLimitBytes: 10_000_000 }
    expect(
      toExportRequest(project, limited, {}, 10_000_000).options.videoBitrate
    ).toBeGreaterThan(toExportRequest(project, limited).options.videoBitrate)
  })

  test('reports a limit the project cannot reach', () => {
    const limited = { ...settings, sizeLimitBytes: 250_000 }
    expect(exportSizeBudget(limited, 60_000_000).fits).toBe(false)
  })

  test('the audio format asks for audio only, when the project can export it', () => {
    expect(
      preferredExportSettings(project, { format: 'audio' }, [30])
    ).toMatchObject({ format: 'video', audioOnly: true })
    const silent = projectWith(imageAsset('a'))
    expect(
      preferredExportSettings(silent, { format: 'audio' }, [30])
    ).toMatchObject({ format: 'video', audioOnly: false })
  })

  test('preferences carry the limit in megabytes', () => {
    expect(
      preferredExportSettings(project, { sizeLimitMegabytes: 10 }, [30])
        .sizeLimitBytes
    ).toBe(10_000_000)
  })
})

describe('export formats', () => {
  const project = projectWith(videoAsset('a', 8_000_000))
  const settings = defaultExportSettings(project)

  test('a GIF request is silent, sized from the canvas and flagged', () => {
    const request = toExportRequest(project, {
      ...settings,
      format: 'gif',
      gif: { width: 320, fps: 10 },
    })
    expect(request.options).toMatchObject({
      width: 320,
      height: 180,
      fps: 10,
      gif: true,
      audioOnly: false,
    })
  })

  test('a WAV request asks for the WAV container', () => {
    expect(
      toExportRequest(project, {
        ...settings,
        audioOnly: true,
        audioContainer: 'wav',
      }).options
    ).toMatchObject({ audioOnly: true, audioContainer: 'wav' })
    expect(
      toExportRequest(project, { ...settings, audioOnly: true }).options
    ).not.toHaveProperty('audioContainer')
  })

  test('loudness presets become a target and a true-peak ceiling', () => {
    expect(
      toExportRequest(project, { ...settings, loudness: 'podcast' }).options
        .loudness
    ).toEqual({ targetLufs: -16, ceilingDbtp: -1 })
    expect(toExportRequest(project, settings).options).not.toHaveProperty(
      'loudness'
    )
  })

  test('the deliverable follows audioOnly before the format', () => {
    expect(exportKind(settings)).toBe('video')
    expect(exportKind({ ...settings, format: 'gif' })).toBe('gif')
    expect(exportKind({ ...settings, format: 'gif', audioOnly: true })).toBe(
      'audio'
    )
  })

  test('estimates every format', () => {
    expect(
      estimateExportBytes(project, {
        ...settings,
        audioOnly: true,
        audioContainer: 'wav',
      })
    ).toBe(44 + 8 * 48_000 * 4)
    expect(estimateExportBytes(project, { ...settings, audioOnly: true })).toBe(
      128_000
    )
    expect(
      estimateExportBytes(project, { ...settings, format: 'gif' })
    ).toBeGreaterThan(0)
    expect(
      estimateExportBytes(project, { ...settings, format: 'fcpxml' })
    ).toBeLessThan(10_000)
  })
})

describe('projectHasAudio', () => {
  test('a video clip has audio', () => {
    expect(projectHasAudio(projectWith(videoAsset('a', 1_000_000)))).toBe(true)
  })

  test('photos alone have no audio', () => {
    expect(projectHasAudio(projectWith(imageAsset('a')))).toBe(false)
  })

  test('an audio clip has audio', () => {
    const base = projectWith(imageAsset('a'))
    const project = addAudioClip(base, audioAsset('m', 2_000_000), 'music', 0)

    expect(projectHasAudio(project)).toBe(true)
  })
})

describe('toExportRequest', () => {
  test('exports a standalone audio track and preserves the visual export range rules', () => {
    const project = addAudioClip(
      projectWith(),
      audioAsset('song', 2_000_000),
      'sound',
      250_000
    )
    const settings = defaultExportSettings(project)
    expect(toExportRequest(project, settings).timeline.durationUs).toBe(0)
    const audio = { ...settings, audioOnly: true }
    expect(toExportRequest(project, audio).timeline).toMatchObject({
      durationUs: 2_250_000,
      segments: [],
      audio: [{ id: 'sound', startUs: 250_000, inUs: 0, outUs: 2_000_000 }],
    })
    expect(estimateExportBytes(project, audio)).toBeGreaterThan(0)
  })

  test('reads original media and carries the output settings', () => {
    const project = projectWith(videoAsset('a', 1_000_000))
    const settings = defaultExportSettings(project)

    const request = toExportRequest(project, settings)

    expect(request.timeline.segments[0]?.uri).toBe('file:///media/a.mp4')
    expect(request.options).toEqual({
      width: 1920,
      height: 1080,
      fps: 30,
      videoBitrate: settings.resolution.videoBitrate,
      audioBitrate: AUDIO_BITRATE,
      videoCodec: 'h264',
      audioOnly: false,
    })
  })

  test('stabilized clips export with their stabilization files', () => {
    const project = setClipStabilization(
      projectWith(videoAsset('a', 1_000_000)),
      'clip-a',
      1
    )

    expect(
      toExportRequest(project, defaultExportSettings(project), {
        'a.stab3-100': 'file:///proxies/a.stab3-100.json',
      }).timeline.segments[0]?.stabilize
    ).toEqual({ uri: 'file:///proxies/a.stab3-100.json' })
  })

  test('carries the chosen frame rate, codec and audio only', () => {
    const project = projectWith(videoAsset('a', 1_000_000))
    const settings = {
      ...defaultExportSettings(project),
      fps: 24,
      codec: 'hevc' as const,
      audioOnly: true,
    }

    expect(toExportRequest(project, settings).options).toMatchObject({
      fps: 24,
      videoCodec: 'hevc',
      audioOnly: true,
    })
  })

  test('a muted main track exports without its original audio', () => {
    const project = setMainTrackMuted(
      projectWith(videoAsset('a', 1_000_000)),
      true
    )
    const settings = { ...defaultExportSettings(project), audioOnly: true }

    expect(
      toExportRequest(project, settings).timeline.segments[0]?.volume
    ).toBe(0)
  })
})

describe('estimateExportBytes', () => {
  test('grows with the duration and the bitrate', () => {
    const project = projectWith(videoAsset('a', 8_000_000))
    const settings = {
      ...defaultExportSettings(project),
      resolution: exportResolutions(project)[0],
    }

    expect(estimateExportBytes(project, settings)).toBe(
      settings.resolution.videoBitrate + AUDIO_BITRATE
    )
  })

  test('counts audio that runs past the video', () => {
    const project = addAudioClip(
      projectWith(videoAsset('a', 8_000_000)),
      audioAsset('song', 16_000_000),
      'music',
      0
    )
    const settings = {
      ...defaultExportSettings(project),
      resolution: exportResolutions(project)[0],
    }

    expect(estimateExportBytes(project, settings)).toBe(
      (settings.resolution.videoBitrate + AUDIO_BITRATE) * 2
    )
  })

  test('a smaller quality gives a smaller file', () => {
    const project = projectWith(videoAsset('a', 8_000_000))
    const settings = defaultExportSettings(project)

    expect(
      estimateExportBytes(project, { ...settings, quality: 'smaller' })
    ).toBeLessThan(estimateExportBytes(project, settings))
  })

  test('audio only counts the audio alone', () => {
    const project = projectWith(videoAsset('a', 8_000_000))
    const settings = { ...defaultExportSettings(project), audioOnly: true }

    expect(estimateExportBytes(project, settings)).toBe(AUDIO_BITRATE)
  })
})

describe('canExportAudioOnly', () => {
  test('needs audio and clips at normal speed that are not reversed', () => {
    const project = projectWith(videoAsset('a', 1_000_000))
    const fast = {
      ...project,
      clips: project.clips.map((clip) => ({ ...clip, speed: 2 })),
    }

    expect(canExportAudioOnly(project)).toBe(true)
    expect(canExportAudioOnly(fast)).toBe(false)
    const reversed = reverseClip(
      project,
      'clip-a',
      videoAsset('rev', 1_000_000),
      { inUs: 0, outUs: 1_000_000 }
    )
    expect(canExportAudioOnly(reversed)).toBe(false)
    expect(canExportAudioOnly(projectWith(imageAsset('a')))).toBe(false)
  })
})

describe('export hints', () => {
  test('name the trade-off of a resolution and a frame rate', () => {
    expect([480, 720, 1080, 2160].map(resolutionHint)).toEqual([
      'smallest',
      'small',
      'sharp',
      'largest',
    ])
    expect([24, 25, 30, 60].map(frameRateHint)).toEqual([
      'film',
      'film',
      'standard',
      'smooth',
    ])
  })
})
