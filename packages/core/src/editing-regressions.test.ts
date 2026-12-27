import { expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import { planCutSnaps } from './cut-snap.ts'
import { describeChange } from './describe-change.ts'
import { toEngineTimeline } from './engine.ts'
import { withBranding } from './export-branding.ts'
import { extractClipAudio } from './extract-audio.ts'
import { toFcpxmlProject } from './fcpxml.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { readFontLibrary } from './font-library.ts'
import { readLookPresets } from './look-preset.ts'
import { addMarkers } from './markers.ts'
import { readZipEntries } from './project-zip/zip-reader.ts'
import { applyTextTemplate, textTemplateOf } from './text-templates.ts'
import { addText, setTextAnimation, styleText } from './text.ts'

const project = projectWith(videoAsset('a', 4_000_000))
const music = addAudioClip(project, audioAsset('b', 8_000_000), 'music', 0)

test('changing the audio track and start together is a move', () => {
  const moved = {
    ...music,
    audioClips: music.audioClips.map((clip) => ({
      ...clip,
      startUs: 200_000,
      track: 1,
    })),
  }
  expect(describeChange(music, moved)).toBe('move')
})

test('a beat below the source sample resolution does not claim a cut', () => {
  const pair = projectWith(
    videoAsset('a', 4_000_000),
    videoAsset('b', 4_000_000)
  )
  const slow = {
    ...pair,
    clips: pair.clips.map((clip) => ({
      ...clip,
      speed: 0.1,
      inUs: 1_000_000,
      outUs: 2_000_000,
    })),
  }
  expect(
    planCutSnaps(
      addMarkers(slow, [{ id: 'beat', timeUs: 10_000_004 }]),
      200_000
    )
  ).toEqual([])
})

test('discarded markers do not exclude subsequent beats', () => {
  const markers = [-10_000, 0, 40_000, 80_000].map((timeUs) => ({
    id: String(timeUs),
    timeUs,
  }))
  expect(
    addMarkers(project, markers).markers.map((marker) => marker.timeUs)
  ).toEqual([0, 80_000])
})

test('the closing card follows the audio beyond the main track', () => {
  const timeline = toEngineTimeline(
    withBranding(music, {
      watermark: null,
      outro: { uri: 'outro.png', width: 1440, height: 1440 },
    })
  )
  expect(timeline.durationUs).toBe(10_000_000)
  expect(timeline.overlays.at(-1)).toMatchObject({
    startUs: 8_000_000,
    uri: 'outro.png',
    outUs: 2_000_000,
  })
})

test('extracting the audio keeps both voice processing settings', () => {
  const cleaned = {
    ...project,
    clips: project.clips.map((clip) => ({
      ...clip,
      noiseReduction: 0.8,
      enhanceVoice: true,
    })),
  }
  expect(
    toEngineTimeline(extractClipAudio(cleaned, 'clip-a', 'sound')).audio[0]
  ).toMatchObject({ noiseReduction: 0.8, enhanceVoice: true })
})

test('FCPXML uses static opacity even if a fade starts at zero', () => {
  const fading = {
    ...project,
    clips: project.clips.map((clip) => ({
      ...clip,
      fadeInUs: 500_000,
      transform: { ...clip.transform, opacity: 0.6 },
    })),
  }
  expect(
    toFcpxmlProject(fading, { name: 'Fading', mediaName: () => 'a.mp4' })
  ).toContain('adjust-blend amount="0.6"')
})

test('a template replaces typewriter options even when the duration matches', () => {
  const typed = setTextAnimation(addText(project, 't', 0, 'Hello'), 't', 'in', {
    kind: 'typewriter',
    durationUs: 1_200_000,
    cursor: true,
    unit: 'word',
  })
  expect(applyTextTemplate(typed, 't', 'diary').texts[0]?.animIn).toEqual({
    kind: 'typewriter',
    durationUs: 1_200_000,
  })
})

test('a custom box disqualifies the caption template', () => {
  const caption = applyTextTemplate(
    addText(project, 't', 0, 'Hello'),
    't',
    'caption'
  )
  expect(textTemplateOf(caption.texts.at(0)!)).toBe('caption')
  const boxed = styleText(caption, 't', {
    box: { color: '#ffffff', radius: 0.3, lines: true },
  })
  expect(textTemplateOf(boxed.texts.at(0)!)).toBeUndefined()
})

test('library readers distinguish unreadable data from empty libraries', () => {
  expect(readFontLibrary('{"version":2,"fonts":[]}')).toBeNull()
  expect(readFontLibrary('{"version":1,"fonts":[]}')).toEqual([])
  expect(readLookPresets('{"presets":[{}]}')).toBeNull()
  expect(readLookPresets('{"presets":[]}')).toEqual([])
})

test('an empty ZIP64 archive may carry a maximum length comment', async () => {
  const data = new DataView(new ArrayBuffer(56 + 20 + 22 + 65535))
  data.setUint32(0, 0x06064b50, true)
  data.setUint32(4, 44, true)
  data.setUint32(56, 0x07064b50, true)
  data.setUint32(72, 1, true)
  data.setUint32(76, 0x06054b50, true)
  data.setUint32(92, 0xffffffff, true)
  data.setUint16(96, 65535, true)
  expect(await readZipEntries(new Blob([data]))).toEqual([])
})
