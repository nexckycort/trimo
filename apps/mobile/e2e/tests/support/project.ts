import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { crc32 } from 'node:zlib'
import type { Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, PACKAGE } from './adb.ts'
import { mediaOptimized } from './app.ts'

const FIXTURES = resolve(import.meta.dirname, '../../fixtures')
const MIME = 'application/vnd.trimo.project'

export type Fixture =
  | 'captions'
  | 'captions-short'
  | 'audio-tracks'
  | 'rough-cut'
  | 'effects'
  | 'mix-long'
  | 'trimmed-cuts'
  | 'short-transitions'
  | 'many-cuts'
  | 'text-animations'
  | 'colored-background'

export const openFixtureProject = async (
  device: Device,
  screen: Screen,
  fixture: Fixture
) => {
  const generate = GENERATED[fixture]
  const archive = `trimo-e2e-${fixture}.trimo`
  const local = resolve(tmpdir(), archive)
  writeFileSync(
    local,
    zip([
      entry(
        'manifest.json',
        `projects/${generate?.from ?? fixture}/manifest.json`
      ),
      generate
        ? generated('project.json', generate.project())
        : entry('project.json', `projects/${fixture}/project.json`),
      ...(fixture === 'effects'
        ? Array.from({ length: 6 }, (_, index) =>
            entry(`media/a${index}.mp4`, 'media/trimo-e2e-a.mp4')
          )
        : [
            entry(
              'media/a.mp4',
              FIRST_MEDIA[fixture] ?? 'media/trimo-e2e-a.mp4'
            ),
          ]),
      ...(fixture === 'trimmed-cuts' ||
      fixture === 'short-transitions' ||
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
    ])
  )
  await openProjectArchive(device, screen, local, archive)
}

export const openProjectArchive = async (
  device: Device,
  screen: Screen,
  local: string,
  archive: string
) => {
  await openArchiveBeforeOptimization(device, screen, local, archive)
  await mediaOptimized(screen)
}

export const openArchiveBeforeOptimization = (
  device: Device,
  screen: Screen,
  local: string,
  archive: string
) => {
  adb(device, 'push', local, `/sdcard/Download/${archive}`)
  adb(
    device,
    'shell',
    'content call --uri content://media/ --method scan_volume --arg external_primary'
  )
  const id = /_id=(\d+)/.exec(
    adb(
      device,
      'shell',
      `content query --uri content://media/external/file --projection _id --where "_display_name='${archive}'"`
    )
  )?.[1]
  if (!id) throw new Error('The project archive is not in the media store')
  adb(
    device,
    'shell',
    `am start -a android.intent.action.VIEW -d content://media/external/file/${id} -t ${MIME} --grant-read-uri-permission ${PACKAGE}`
  )
  return expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 60_000 })
}

type Entry = { name: Buffer; data: Buffer }

const entry = (name: string, fixture: string): Entry => ({
  name: Buffer.from(name),
  data: readFileSync(resolve(FIXTURES, fixture)),
})

const generated = (name: string, text: string): Entry => ({
  name: Buffer.from(name),
  data: Buffer.from(text),
})

const readProject = (folder: string) =>
  JSON.parse(
    readFileSync(resolve(FIXTURES, `projects/${folder}/project.json`), 'utf8')
  )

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
  const project = readProject('captions-short')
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
  const project = readProject('captions-short')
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

const GENERATED: Partial<
  Record<string, { from: string; project: () => string }>
> = {
  'mix-long': { from: 'audio-tracks', project: longMixProject },
  'many-cuts': { from: 'trimmed-cuts', project: manyCutsProject },
  'short-transitions': {
    from: 'trimmed-cuts',
    project: shortTransitionsProject,
  },
  'text-animations': { from: 'captions-short', project: textAnimationsProject },
  'colored-background': {
    from: 'captions-short',
    project: coloredBackgroundProject,
  },
}

export const zip = (entries: Entry[]) => {
  const files = entries.map((file) => Buffer.concat([header(file), file.data]))
  const directory = entries.map((file, index) =>
    Buffer.concat([
      record(0x02014b50, [20]),
      header(file).subarray(4, 30),
      fields([0, 0, 0], [0]),
      fields(
        [],
        [files.slice(0, index).reduce((sum, part) => sum + part.length, 0)]
      ),
      file.name,
    ])
  )
  const directorySize = directory.reduce((sum, part) => sum + part.length, 0)
  return Buffer.concat([
    ...files,
    ...directory,
    record(0x06054b50, [0, 0, entries.length, entries.length]),
    fields(
      [],
      [directorySize, files.reduce((sum, part) => sum + part.length, 0)]
    ),
    fields([0], []),
  ])
}

const DOS_DATE = 0x21

const header = (file: Entry) =>
  Buffer.concat([
    record(0x04034b50, [20, 0, 0, 0, DOS_DATE]),
    fields([], [crc32(file.data), file.data.length, file.data.length]),
    fields([file.name.length, 0], []),
    file.name,
  ])

const record = (signature: number, shorts: number[]) =>
  Buffer.concat([fields([], [signature]), fields(shorts, [])])

const fields = (shorts: number[], longs: number[]) => {
  const buffer = Buffer.alloc(shorts.length * 2 + longs.length * 4)
  shorts.forEach((value, index) => buffer.writeUInt16LE(value, index * 2))
  longs.forEach((value, index) =>
    buffer.writeUInt32LE(value, shorts.length * 2 + index * 4)
  )
  return buffer
}
