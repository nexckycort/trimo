import { readFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { resolve } from 'node:path'
import { DEFAULT_DUCK, DEFAULT_TRANSFORM } from '@trimo/core'
import { writeZip, type ZipInput } from '@trimo/core/project-zip'

const FIXTURES = resolve(import.meta.dirname, '../../fixtures')

export type Fixture =
  | 'captions'
  | 'captions-short'
  | 'audio-tracks'
  | 'many-overlays'
  | 'rough-cut'
  | 'effects'
  | 'mix-long'
  | 'trimmed-cuts'
  | 'short-transitions'
  | 'short-music'
  | 'short-music-transitions'
  | 'many-cuts'
  | 'text-animations'
  | 'colored-background'
  | 'beat-failure'
  | 'voice-failure'
  | 'voice-failure-copy'

const EFFECT_ASSETS = Array.from({ length: 6 }, (_, index) => `a${index}`)

export const writeFixture = async (local: string, fixture: Fixture) => {
  const generate = GENERATED[fixture]
  const entries = [
    entry('manifest.json', 'projects/manifest.json'),
    generate
      ? { path: 'project.json', blob: new Blob([generate()]) }
      : entry('project.json', `projects/${fixture}/project.json`),
    ...(fixture === 'many-overlays'
      ? [entry('media/logo.png', 'media/trimo-e2e-logo.png')]
      : []),
    ...(fixture === 'effects'
      ? EFFECT_ASSETS.map((id) =>
          entry(`media/${id}.mp4`, 'media/trimo-e2e-a.mp4')
        )
      : [
          entry('media/a.mp4', FIRST_MEDIA[fixture] ?? 'media/trimo-e2e-a.mp4'),
        ]),
    ...(fixture === 'trimmed-cuts' ||
    fixture === 'short-transitions' ||
    fixture === 'short-music' ||
    fixture === 'short-music-transitions' ||
    fixture === 'many-cuts'
      ? [
          entry(
            'media/b.mp4',
            fixture === 'many-cuts'
              ? 'media/trimo-e2e-120fps.mp4'
              : 'media/trimo-e2e-b.mp4'
          ),
          entry('media/voice.mp4', 'media/trimo-e2e-gaps.mp4'),
        ]
      : []),
    ...(fixture === 'beat-failure' ||
    fixture === 'voice-failure' ||
    fixture === 'voice-failure-copy'
      ? [{ path: 'media/broken.m4a', blob: new Blob(['not audio']) }]
      : []),
  ]
  await writeArchive(local, entries)
}

export const writeArchive = async (local: string, entries: ZipInput[]) => {
  const file = await open(local, 'w')
  try {
    await writeZip(
      async (position, data) => {
        await file.write(data, 0, data.length, position)
      },
      entries,
      new Date()
    )
  } finally {
    await file.close()
  }
}

const entry = (path: string, fixture: string) => ({
  path,
  blob: new Blob([readFileSync(resolve(FIXTURES, fixture))]),
})

const readProject = (folder: string) =>
  JSON.parse(
    readFileSync(resolve(FIXTURES, `projects/${folder}/project.json`), 'utf8')
  )

const manyOverlaysProject = () => {
  const project = readProject('audio-tracks')
  return JSON.stringify({
    ...project,
    id: 'many-overlays',
    assets: {
      ...project.assets,
      logo: {
        id: 'logo',
        uri: 'media/logo.png',
        kind: 'image',
        durationUs: 0,
        width: 256,
        height: 256,
      },
    },
    overlays: Array.from({ length: 14 }, (_, index) => ({
      id: 'layer-' + index,
      assetId: 'logo',
      startUs: 0,
      inUs: 0,
      outUs: 3000000,
      transform: DEFAULT_TRANSFORM,
      keyframes: [],
      volume: 1,
    })),
  })
}

const longMixProject = () => {
  const project = readProject('audio-tracks')
  const [clip] = project.clips
  return JSON.stringify({
    ...project,
    clips: Array.from({ length: 40 }, (_, index) => ({
      ...clip,
      id: `clip-${index}`,
      speed: 0.1,
    })),
  })
}

const shortTransitionsProject = () => {
  const project = readProject('trimmed-cuts')
  return JSON.stringify({
    ...project,
    clips: Array.from({ length: 8 }, (_, index) => ({
      ...project.clips[index % 2],
      id: `clip-${index}`,
      outUs: 2_500_000,
      transition: index < 7 ? { kind: 'fade', durationUs: 300_000 } : null,
    })),
  })
}

const shortMusicProject = (transitions: boolean) => {
  const project = readProject('trimmed-cuts')
  return JSON.stringify({
    ...project,
    mainTrackMuted: false,
    audioClips: [{ ...project.audioClips[0], outUs: 2_000_000 }],
    clips: project.clips.map((clip: object, index: number) => ({
      ...clip,
      transition:
        transitions && index < 3 ? { kind: 'fade', durationUs: 500_000 } : null,
    })),
  })
}

const manyCutsProject = () => {
  const project = readProject('trimmed-cuts')
  return JSON.stringify({
    ...project,
    clips: Array.from({ length: 8 }, (_, index) => ({
      ...project.clips[index % 2],
      id: `clip-${index}`,
      inUs: 1_000_000,
      outUs: 2_230_000,
      filter: index % 5 === 4 ? null : 'highSaturation',
      transition:
        index % 5 === 3 && index < 7
          ? { kind: 'zoomIn', durationUs: 500_000 }
          : null,
    })),
  })
}

const textAnimationsProject = () => {
  const project = readProject('captions')
  const [text] = project.texts
  const [clip] = project.clips
  const cell = (
    index: number,
    name: string,
    animations: Record<string, unknown>
  ) => ({
    ...text,
    ...animations,
    id: `text-${index}`,
    group: undefined,
    text: `${name} ab`,
    startUs: 0,
    endUs: 4_000_000,
    x: 0.2 + (index % 3) * 0.3,
    y: 0.06 + Math.floor(index / 3) * 0.11,
    size: 0.022,
    background: index % 2 === 0,
  })
  return JSON.stringify({
    ...project,
    clips: [{ ...clip, transform: { ...clip.transform, opacity: 0 } }],
    texts: [
      ...ANIMATIONS.map((kind) => ({
        animIn: { kind, durationUs: 1_500_000 },
        animOut: { kind, durationUs: 1_000_000 },
      })),
      ...LOOPS.map((kind) => ({ animLoop: { kind, speed: 1 } })),
    ].map((animations, index) =>
      cell(index, [...ANIMATIONS, ...LOOPS][index]!, animations)
    ),
  })
}

export const COLORED_BACKGROUND = [255, 59, 92]

const coloredBackgroundProject = () => {
  const project = readProject('captions')
  const [clip] = project.clips
  return JSON.stringify({
    ...project,
    background: {
      kind: 'color',
      color: `#${Buffer.from(COLORED_BACKGROUND).toString('hex')}`,
    },
    clips: [{ ...clip, transform: { ...clip.transform, scale: 0.5 } }],
    texts: [],
  })
}

const brokenAudioProject = (id: string, voice: boolean) => {
  const project = readProject('audio-tracks')
  const [first, second] = project.audioClips
  return JSON.stringify({
    ...project,
    id,
    name: id,
    assets: {
      ...project.assets,
      broken: {
        id: 'broken',
        uri: 'media/broken.m4a',
        kind: 'audio',
        durationUs: 2_000_000,
        width: 0,
        height: 0,
      },
    },
    audioClips: [
      { ...first, assetId: 'broken', ...(voice ? { voice: true } : {}) },
      {
        ...second,
        startUs: 2_000_000,
        ...(voice ? { duck: DEFAULT_DUCK } : {}),
      },
    ],
  })
}

const ANIMATIONS = [
  'fade',
  'typewriter',
  'words',
  'pop',
  'zoom',
  'bounce',
  'slideUp',
  'slideDown',
  'slideLeft',
  'slideRight',
  'blur',
  'spin',
  'glow',
]
const LOOPS = ['pulse', 'float', 'blink', 'shake', 'bounce', 'wave', 'glow']

const FIRST_MEDIA: Partial<Record<string, string>> = {
  'rough-cut': 'media/trimo-e2e-gaps.mp4',
  'many-cuts': 'media/trimo-e2e-120fps.mp4',
}

const shortCaptionsProject = () => {
  const project = readProject('captions')
  return JSON.stringify({
    ...project,
    id: 'e2e-captions-short',
    name: 'Captions short',
    texts: project.texts.slice(0, 2),
  })
}

const effectsProject = () => {
  const project = readProject('captions')
  const kinds = ['glitch', 'vhs', 'sparkle']
  return JSON.stringify({
    ...project,
    version: 3,
    id: 'effects',
    name: 'Effects playback',
    texts: [],
    audioTracks: [],
    assets: Object.fromEntries(
      EFFECT_ASSETS.map((id) => [
        id,
        { ...project.assets.a, id, uri: `media/${id}.mp4` },
      ])
    ),
    clips: EFFECT_ASSETS.map((assetId, index) => ({
      ...project.clips[0],
      id: `clip-${index}`,
      assetId,
      transition:
        index < EFFECT_ASSETS.length - 1
          ? { kind: 'dissolve', durationUs: 500_000 }
          : undefined,
      effect: { kind: kinds[index % kinds.length], intensity: 0.7 },
    })),
  })
}

const GENERATED: Partial<Record<Fixture, () => string>> = {
  'captions-short': shortCaptionsProject,
  effects: effectsProject,
  'mix-long': longMixProject,
  'many-overlays': manyOverlaysProject,
  'many-cuts': manyCutsProject,
  'short-transitions': shortTransitionsProject,
  'short-music': () => shortMusicProject(false),
  'short-music-transitions': () => shortMusicProject(true),
  'text-animations': textAnimationsProject,
  'colored-background': coloredBackgroundProject,
  'beat-failure': () => brokenAudioProject('e2e-beat-failure', false),
  'voice-failure': () => brokenAudioProject('e2e-voice-failure', true),
  'voice-failure-copy': () =>
    brokenAudioProject('e2e-voice-failure-copy', true),
}
