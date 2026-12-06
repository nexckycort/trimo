import { mkdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { themes } from '@trimo/theme'
import { exportFile, output, work } from './config'
import { type Format, type Overlay, subtitles } from './overlay'
import { beat, type Section, score } from './score'
import { at, fps, keys, take } from './take'

type Rect = [number, number, number, number]
type Pane = { src: Rect; dst: [number, number, number] }
type Shot = {
  source: string
  start: number
  beats: number
  section: Section['kind']
  view: string
  speed?: number
  overlay?: Omit<Overlay, 'seconds' | 'chips'>
}

const capture = `${work}/capture.mkv`
const preview: Rect = [413, 64, 1056, 594]
const fpsReading = fps('hook', 'final')
const badge =
  fpsReading.median >= 59.5
    ? '60 FPS · tiempo real'
    : `${Math.round(fpsReading.median)} FPS · tiempo real`

const clampX = (x: number, w: number) =>
  Math.round(Math.min(Math.max(x, 0), 1920 - w))
const stacked =
  (
    top: number,
    pane: number,
    actionAspect: number,
    actions: Record<string, Rect>
  ) =>
  (view: string): Pane[] => {
    const [name, center] = view.split(':')
    const w = Math.round(1920 / (actionAspect > 2 ? 2.1 : 2.9))
    const h = Math.round(w / actionAspect)
    const action =
      name === 'timeline' || name === 'preview'
        ? ([
            clampX((name === 'preview' ? 640 : Number(center)) - w / 2, w),
            Math.min(1080 - h, 677),
            w,
            h,
          ] as Rect)
        : actions[name ?? '']
    if (!action) throw new Error(`Unknown view ${view}`)
    return [
      { src: preview, dst: [0, top, 1080] },
      { src: action, dst: [0, pane, 1080] },
    ]
  }

const views: Record<string, (view: string) => Pane[]> = {
  'trimo-vertical': stacked(392, 1030, 1080 / 660, {
    hook: [1440, 40, 480, 293],
    insp: [1440, 40, 480, 293],
    inspLow: [1440, 160, 480, 293],
    text: [1440, 48, 480, 293],
    status: [1440, 787, 480, 293],
  }),
  'trimo-linkedin': stacked(262, 884, 1080 / 380, {
    hook: [1360, 48, 560, 197],
    insp: [1360, 48, 560, 197],
    inspLow: [1360, 240, 560, 197],
    text: [1360, 48, 560, 197],
    status: [1360, 880, 560, 197],
  }),
  'trimo-landing': (view) => {
    const [name, center] = view.split(':')
    const rects: Record<string, Rect> = {
      hook: [400, 40, 1520, 855],
      insp: [480, 0, 1440, 810],
      inspLow: [480, 40, 1440, 810],
      text: [480, 0, 1440, 810],
      tools: [0, 0, 1520, 855],
      preview: [380, 30, 1140, 641],
      status: [1280, 720, 640, 360],
      wide: [0, 0, 1920, 1080],
    }
    const rect =
      name === 'timeline'
        ? ([clampX(Number(center) - 480, 960), 500, 960, 540] as Rect)
        : rects[name ?? '']
    if (!rect) throw new Error(`Unknown view ${view}`)
    return [{ src: rect, dst: [0, 0, 1920] }]
  },
}

const ui = (
  start: number,
  beats: number,
  section: Section['kind'],
  view: string,
  overlay: Shot['overlay'] = {}
): Shot => ({
  source: capture,
  start,
  beats,
  section,
  view,
  overlay: { badge, ...overlay },
})

const live = 'Tiempo real, sin acelerar'
const hook = at('hook')
const cut = (seconds: number) => 12 + (seconds * 1920 * 0.92) / 42.05
const committed =
  keys.find((key) => key.key === 'Ctrl+Enter')?.seconds ?? at('text') + 2
const exportStart = at('export') + 0.1
const exportBeats = 4
const exportSpeed = Math.round(
  (at('result') + 0.4 - exportStart) / (exportBeats * beat)
)
const exportShot: Shot = {
  ...ui(exportStart, exportBeats, 'drop', 'status', {
    text: 'Exporta.',
    badge: `Acelerado ×${exportSpeed}`,
  }),
  speed: exportSpeed,
}
const end = (beats: number): Shot => ({
  source: exportFile,
  start: take.timelineSeconds - 5,
  beats,
  section: 'end',
  view: 'end',
  overlay: {
    end: {
      lines: [
        'Clips 4K · interfaz a 60 FPS',
        'Sin instalar nada',
        'Todo nuestro código: TypeScript',
      ],
      url: 'trimo-editor.nyv.app',
      tagline: 'Trimo · gratis y open source',
      beat,
    },
  },
})

const opening = (long: boolean): Shot[] => [
  ui(hook + 0.85, long ? 4 : 3, 'drop', 'hook', {
    text: 'Esto es una\\Npestaña de Chrome.',
  }),
  ui(hook + (long ? 2.85 : 2.35), 2, 'drop', 'hook', {
    text: 'Video 4K.',
    accent: 'Editado en vivo.',
    note: live,
  }),
  ...(long
    ? [
        ui(at('scrub') - 1.3, 2, 'drop', `timeline:${cut(3)}`, {
          text: 'Filtros al vuelo.',
          note: live,
        }),
      ]
    : []),
  ui(at('scrub') + 0.25, long ? 4 : 2, 'drop', `timeline:${cut(16)}`, {
    text: 'Recorre 4K.',
    accent: 'Sin lag.',
    note: live,
  }),
  ui(at('split') + 0.15, long ? 4 : 3, 'drop', `timeline:${cut(10.5)}`, {
    text: 'Corta.',
  }),
  ui(at('split') + 1.85, long ? 2 : 1, 'drop', `timeline:${cut(10.5)}`, {
    text: 'Borra.',
  }),
  ui(at('trim') + 0.15, long ? 3 : 2, 'drop', `timeline:${cut(5.9)}`, {
    text: 'Recorta.',
  }),
  ui(
    at('reorder') + 0.1,
    long ? 4 : 3,
    'drop',
    `timeline:${cut(long ? 12 : 6)}`,
    { text: 'Reordena.' }
  ),
  ui(at('transition') + 0.85, 3, 'build', 'insp', { text: 'Transiciones.' }),
  ui(at('speed') - 0.5, 1, 'build', `timeline:${cut(4)}`, {
    text: 'Transiciones.',
  }),
]

const middle = (long: boolean): Shot[] => [
  ui(at('speed') + 0.7, long ? 3 : 2, 'drop', 'insp', {
    text: 'Velocidad 2×.',
  }),
  ui(at('keyframe') + 0.25, 1, 'drop', `timeline:${cut(22)}`, {
    text: 'Keyframes.',
  }),
  ui(at('keyframe') + 1.6, 1, 'drop', 'inspLow', { text: 'Keyframes.' }),
  ui(at('keyframe') + 3.0, long ? 3 : 2, 'drop', 'preview', {
    text: 'Zoom animado.',
  }),
  ui(committed - (long ? 0.85 : 0.75), long ? 4 : 2, 'drop', 'text', {
    text: 'Títulos.',
  }),
  ui(at('sweep') + 0.35, long ? 3 : 2, 'drop', `timeline:${cut(15)}`, {
    text: 'Ida y vuelta.',
    accent: 'Sin esperas.',
  }),
]

const edits: (Format & { shots: Shot[] })[] = [
  {
    name: 'trimo-vertical',
    w: 1080,
    h: 1920,
    shots: [...opening(false), ...middle(false), end(7)],
  },
  {
    name: 'trimo-linkedin',
    w: 1080,
    h: 1350,
    shots: [
      ...opening(false),
      ...middle(true),
      ui(at('final') + 0.4, 3, 'drop', 'preview', { text: 'Tu video, listo.' }),
      exportShot,
      end(8),
    ],
  },
  {
    name: 'trimo-landing',
    w: 1920,
    h: 1080,
    shots: [
      ...opening(true),
      ...middle(true),
      ui(at('final') + 0.4, 6, 'drop', 'preview', { text: 'Tu video, listo.' }),
      exportShot,
      end(9),
    ],
  },
]

const background = themes.dark.background.replace('#', '0x')
const graph = (format: Format, shot: Shot) => {
  const seconds = shot.beats * beat
  const timing = `setpts=(PTS-STARTPTS)/${shot.speed ?? 1},fps=60`
  if (shot.view === 'end') {
    const cover = `scale=${format.w}:${format.h}:force_original_aspect_ratio=increase,crop=${format.w}:${format.h}`
    return `[0:v]${timing},${cover},gblur=sigma=2.5,drawbox=c=black@0.42:t=fill,setsar=1[v]`
  }
  const framing = views[format.name]
  if (!framing) throw new Error(`No framing for ${format.name}`)
  const panes = framing(shot.view)
  const pieces = panes.map((pane, index) => {
    const [x, y, w, h] = pane.src
    return `[s${index}]crop=${w}:${h}:${x}:${y},scale=${pane.dst[2]}:-2:flags=lanczos[p${index}]`
  })
  const layers = panes.map(
    (pane, index) =>
      `[${index ? `l${index - 1}` : 'bg'}][p${index}]overlay=${pane.dst[0]}:${pane.dst[1]}${index === panes.length - 1 ? ',setsar=1[v]' : `[l${index}]`}`
  )
  return [
    `[0:v]${timing},split=${panes.length}${panes.map((_, index) => `[s${index}]`).join('')}`,
    ...pieces,
    `color=c=${background}:s=${format.w}x${format.h}:r=60:d=${seconds}[bg]`,
    ...layers,
  ].join(';')
}

const sections = (shots: Shot[]) =>
  shots.reduce<Section[]>((list, shot) => {
    const last = list.at(-1)
    if (last?.kind === shot.section) {
      last.beats += shot.beats
      return list
    }
    list.push({ kind: shot.section, beats: shot.beats })
    return list
  }, [])

const selected = edits.filter(
  (edit) =>
    !process.argv.slice(2).some((arg) => arg.startsWith('trimo-')) ||
    process.argv.includes(edit.name)
)
if (process.argv.includes('--plan')) {
  for (const edit of selected)
    console.table(
      edit.shots.map((shot) => ({
        view: shot.view,
        from: shot.start.toFixed(2),
        to: (shot.start + shot.beats * beat * (shot.speed ?? 1)).toFixed(2),
        beats: shot.beats,
        text: shot.overlay?.text ?? '',
      }))
    )
  process.exit(0)
}

for (const edit of selected) {
  const dir = `${work}/${edit.name}`
  await mkdir(dir, { recursive: true })
  const chunks: string[] = []
  for (const [index, shot] of edit.shots.entries()) {
    const seconds = shot.beats * beat
    const span = seconds * (shot.speed ?? 1)
    const chips =
      shot.source === capture && !shot.speed
        ? keys
            .filter(
              (key) =>
                key.seconds >= shot.start - 0.1 &&
                key.seconds < shot.start + span
            )
            .map((key) => ({
              ...key,
              seconds: Math.max(0, key.seconds - shot.start),
            }))
        : []
    await Bun.write(
      `${dir}/shot-${index}.ass`,
      subtitles(edit, { seconds, chips, ...shot.overlay })
    )
    const chunk = `shot-${index}.mp4`
    await Bun.$`ffmpeg -hide_banner -v error -y -threads 4 -ss ${shot.start} -t ${span + 0.2} -i ${shot.source} -an -filter_complex_threads 3 -filter_complex ${`${graph(edit, shot)};[v]ass=shot-${index}.ass[out]`} -map [out] -frames:v ${Math.round(seconds * 60)} -r 60 -c:v libx264 -preset veryfast -crf 17 -threads 4 -pix_fmt yuv420p ${chunk}`.cwd(
      dir
    )
    chunks.push(`file '${basename(chunk)}'`)
  }
  await Bun.write(`${dir}/shots.txt`, chunks.join('\n'))
  await Bun.write(`${dir}/score.wav`, score(sections(edit.shots)))
  await Bun.$`ffmpeg -hide_banner -v error -y -f concat -safe 0 -i shots.txt -i score.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-14:TP=-1.2:LRA=9 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart ${output}/${edit.name}.mp4`.cwd(
    dir
  )
  console.log(
    edit.name,
    sections(edit.shots),
    edit.shots.reduce((total, shot) => total + shot.beats, 0) * beat
  )
}
