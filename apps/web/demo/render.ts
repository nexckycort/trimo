import { mkdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { Schema } from 'effect'
import { output, work } from './config'
import { score } from './score'
import { sources } from './stock'

type Shot = {
  source: string
  start: number
  seconds: number
  kind: 'stock' | 'ui' | 'end'
  title: string
  detail?: string
}
const take = Schema.decodeUnknownSync(
  Schema.Struct({
    captureStartEpochMs: Schema.optional(Schema.Number),
    take: Schema.optional(
      Schema.Struct({
        interactiveMs: Schema.Number,
        elapsedSeconds: Schema.Number,
        realtime: Schema.Number,
        resolution: Schema.optional(Schema.Literals(['4K', '1080p'])),
      })
    ),
    events: Schema.Array(
      Schema.Struct({ label: Schema.String, epochMs: Schema.Number })
    ),
    failure: Schema.optional(Schema.String),
  })
)(await Bun.file(`${output}/metrics.json`).json())
const source = `${work}/capture.mkv`
if (!take.take || !take.captureStartEpochMs || take.failure) {
  throw new Error('A complete recording and metrics.json are required')
}
const captureStart = take.captureStartEpochMs
const epoch = (label: string) => {
  const event = take.events.find((item) => item.label === label)
  if (!event) throw new Error(`Missing marker: ${label}`)
  return (event.epochMs - captureStart) / 1000
}
const ui = (
  label: string,
  next: string,
  max: number,
  title: string,
  detail: string,
  fromEnd = false
): Shot => {
  const start = epoch(label)
  const end = epoch(next)
  const seconds = Math.floor(Math.min(end - start, max) * 60) / 60
  return {
    source,
    start: fromEnd ? end - seconds : start,
    seconds,
    kind: 'ui',
    title,
    detail,
  }
}
const stockFile = (index: number) => {
  const file = sources[index]
  if (!file) throw new Error(`Missing stock clip ${index}`)
  return file
}
const stock = (
  index: number,
  start: number,
  seconds: number,
  title: string,
  detail?: string
): Shot => ({
  source: stockFile(index),
  start,
  seconds,
  kind: 'stock',
  title,
  ...(detail ? { detail } : {}),
})
const value = (number: number) => number.toFixed(2).replace('.', ',')
const realtime = `${value(take.take.realtime)}× tiempo real`
const resolution = take.take.resolution ?? '4K'
const shots = {
  open: ui(
    'open',
    'import',
    3.2,
    'Inicio en frío',
    `${Math.round(take.take.interactiveMs)} ms hasta poder crear un proyecto`
  ),
  import: ui(
    'import',
    'play',
    3.2,
    'Seis clips UHD',
    'Originales de 3840 × 2160',
    true
  ),
  play: ui(
    'play',
    'scrub',
    4.0,
    'Dale al play',
    'WebCodecs decodifica y WebGPU compone'
  ),
  scrub: ui(
    'scrub',
    'split',
    3.9,
    'Recorre la línea de tiempo',
    'Arrastra el cabezal para buscar cualquier fotograma'
  ),
  split: ui(
    'split',
    'transition',
    4.8,
    'Divide. Borra. Deshaz.',
    'La línea de tiempo se ajusta sola'
  ),
  transition: ui(
    'transition',
    'filter',
    4.8,
    'Cambia de escena',
    'Transición de barrido en la vista previa',
    true
  ),
  filter: ui(
    'filter',
    'text',
    4.8,
    'Cambia el color',
    'Del blanco y negro a vívido',
    true
  ),
  text: ui(
    'text',
    'exportSettings',
    6.4,
    'Texto en movimiento',
    'Animación de entrada · Escritura',
    true
  ),
  settings: ui(
    'exportSettings',
    'export',
    3.0,
    `Exporta en ${resolution}`,
    'H.264 · 30 fps'
  ),
  export: ui(
    'export',
    'result',
    2.5,
    'Exportando con WebCodecs',
    'Cronómetro en directo · Corte antes del resultado'
  ),
  result: {
    source,
    start: epoch('result') + 0.25,
    seconds: 3.0,
    kind: 'ui',
    title: realtime,
    detail: `Exportación ${resolution} en ${value(take.take.elapsedSeconds)} s`,
  } satisfies Shot,
}
const stack = 'Motor de video en TypeScript'
const tools = 'WebGPU + WebCodecs · Sin motor propio en Rust o C++ · Sin FFmpeg'
const closing =
  'No siempre hay que bajar en la pila para tener rendimiento de primera clase.'
const end: Shot = {
  source: stockFile(2),
  start: 1,
  seconds: 4.4,
  kind: 'end',
  title: 'Gratis. Open source. Sin instalar.',
  detail: 'trimo-editor.nyv.app',
}

const edits = [
  {
    name: 'trimo-landing',
    w: 1920,
    h: 1080,
    shots: [
      stock(0, 1, 2.1, 'Edita 4K en una pestaña.', 'Chrome · CPU limitada 4×'),
      stock(4, 1, 1.1, 'Seis clips UHD'),
      shots.open,
      shots.import,
      shots.play,
      shots.scrub,
      shots.split,
      shots.transition,
      shots.filter,
      shots.text,
      stock(1, 1, 3.1, stack, tools),
      shots.settings,
      shots.export,
      shots.result,
      stock(3, 2, 3.8, closing),
      end,
    ],
  },
  {
    name: 'trimo-vertical',
    w: 1080,
    h: 1920,
    shots: [
      stock(0, 1, 1.7, '¿Editar 4K\\Nen Chrome?', 'CPU limitada 4×'),
      { ...shots.scrub, seconds: Math.min(2.8, shots.scrub.seconds) },
      { ...shots.split, seconds: Math.min(3.5, shots.split.seconds) },
      {
        ...shots.transition,
        seconds: Math.min(2.8, shots.transition.seconds),
        start: epoch('filter') - Math.min(2.8, shots.transition.seconds),
      },
      {
        ...shots.text,
        seconds: Math.min(2.8, shots.text.seconds),
        start: epoch('exportSettings') - Math.min(2.8, shots.text.seconds),
      },
      stock(
        1,
        1,
        2.2,
        stack,
        'La GPU compone · WebCodecs usa los códecs del equipo'
      ),
      shots.result,
      stock(3, 2, 3.8, closing),
      end,
    ],
  },
  {
    name: 'trimo-linkedin',
    w: 1080,
    h: 1350,
    shots: [
      stock(0, 1, 2.7, 'Edición 4K en\\Nuna pestaña', 'CPU limitada 4×'),
      shots.open,
      shots.play,
      shots.scrub,
      shots.split,
      shots.transition,
      shots.filter,
      { ...shots.text, start: epoch('exportSettings') - 3.9, seconds: 3.9 },
      stock(1, 1, 3.1, stack, 'WebGPU y WebCodecs hacen el trabajo pesado'),
      shots.export,
      shots.result,
      stock(3, 2, 3.8, closing),
      end,
    ],
  },
]

const stamp = (t: number) => {
  const centiseconds = Math.round(t * 100)
  return `0:${String(Math.floor(centiseconds / 6000)).padStart(2, '0')}:${String(Math.floor(centiseconds / 100) % 60).padStart(2, '0')}.${String(centiseconds % 100).padStart(2, '0')}`
}

const ass = (w: number, h: number, shot: Shot) => {
  const vertical = h > w
  const editorShot = shot.kind === 'ui'
  const final = shot.kind === 'end'
  const size = editorShot ? (vertical ? 68 : 60) : vertical ? 95 : 114
  const closingSize = vertical ? 70 : 80
  const lines =
    shot.title === closing
      ? vertical
        ? 'No siempre hay que\\Nbajar en la pila para\\Ntener rendimiento\\Nde primera clase.'
        : 'No siempre hay que bajar en la pila\\Npara tener rendimiento de primera clase.'
      : final
        ? 'Gratis. Open source.\\NSin instalar.'
        : vertical && shot.kind === 'stock' && shot.title === stack
          ? 'Motor de video\\Nen TypeScript'
          : shot.title
  const y = editorShot
    ? h === 1920
      ? 270
      : vertical
        ? 229
        : 918
    : h * (final ? 0.48 : 0.59)
  const dialogue = (
    text: string,
    x: number,
    baseline: number,
    fontSize: number,
    color: string,
    bold = true
  ) =>
    `Dialogue: 0,0:00:00.00,${stamp(shot.seconds)},Text,,0,0,0,,{\\an8\\pos(${Math.floor(x)},${Math.floor(baseline)})\\fs${fontSize}\\b${bold ? 1 : 0}\\1c&H${color}&\\fad(90,0)}${text}`
  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${w}`,
    `PlayResY: ${h}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Text,DejaVu Sans,40,&H00FFFFFF,&H000000FF,&H800B1118,&H80101620,-1,0,0,0,100,100,0,0,1,1,2,8,52,52,10,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    dialogue(
      'T R I M O',
      w / 2,
      editorShot && !vertical ? 24 : h * 0.095,
      vertical ? 32 : 28,
      'B7FBC5'
    ),
    dialogue(
      lines,
      w / 2,
      y,
      shot.title === closing ? closingSize : size,
      'FFFFFF'
    ),
    ...(shot.detail
      ? [
          dialogue(
            shot.detail,
            w / 2,
            y +
              (final
                ? size * 2 + 28
                : vertical && lines.includes('\\N')
                  ? 205
                  : size + (editorShot ? 5 : 20)),
            vertical ? 32 : 36,
            editorShot ? 'DDD4C0' : 'B7FBC5',
            false
          ),
        ]
      : []),
    '',
  ].join('\n')
}

const background = '0x0B1320'
const filters = (w: number, h: number, shot: Shot) => {
  if (shot.kind === 'ui' && h === 1920) {
    const focusExport = shot.title === realtime
    const detail = focusExport
      ? 'crop=340:160:1580:920,scale=720:338'
      : 'crop=1700:155:0:716,scale=1000:92'
    return (
      [
        '[0:v]split=3[a][b][c]',
        '[a]crop=1090:622:398:70,scale=1000:570,pad=1080:1920:40:615:color=0x0B1320[back]',
        '[b]crop=1264:46:328:0,scale=1052:38[hud]',
        `[c]${detail}[detail]`,
        '[back][hud]overlay=(W-w)/2:475[withhud]',
        '[withhud][detail]overlay=(W-w)/2:1279',
      ].join(';') + ','
    )
  }
  if (shot.kind === 'ui') {
    const inner = w === 1920 ? 1536 : 1032
    const y = w === 1920 ? 54 : 415
    return `scale=${inner}:-2,pad=${w}:${h}:(ow-iw)/2:${y}:${background},`
  }
  return `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},drawbox=color=0x08121D@${shot.kind === 'end' ? '0.44' : '0.24'}:t=fill,`
}

for (const edit of edits) {
  if (process.argv.length > 2 && !process.argv.includes(edit.name)) continue
  const dir = `${work}/${edit.name}`
  await mkdir(dir, { recursive: true })
  const chunks: string[] = []
  for (const [index, shot] of edit.shots.entries()) {
    if (shot.seconds < 0.15) throw new Error(`Shot is too short: ${shot.title}`)
    const subtitle = `shot-${index}.ass`
    const chunk = `shot-${index}.mp4`
    await Bun.write(`${dir}/${subtitle}`, ass(edit.w, edit.h, shot))
    const graph = `${filters(edit.w, edit.h, shot)}setsar=1,fps=60,ass=${subtitle}`
    await Bun.$`ffmpeg -hide_banner -v error -y -threads 3 -ss ${shot.start} -i ${shot.source} -t ${shot.seconds} -an -filter_complex_threads 2 -filter_complex ${graph} -c:v libx264 -preset veryfast -crf 18 -threads 4 -pix_fmt yuv420p ${chunk}`.cwd(
      dir
    )
    chunks.push(`file '${basename(chunk)}'`)
  }
  await Bun.write(`${dir}/shots.txt`, chunks.join('\n'))
  await Bun.write(
    `${dir}/score.wav`,
    score(edit.shots.reduce((total, shot) => total + shot.seconds, 0))
  )
  await Bun.$`ffmpeg -hide_banner -v error -y -f concat -safe 0 -i shots.txt -i score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -shortest -movflags +faststart ${output}/${edit.name}.mp4`.cwd(
    dir
  )
}
