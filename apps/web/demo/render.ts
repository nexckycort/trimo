import { mkdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { output, work } from './config'
import {
  decimal,
  type Format,
  resultText,
  type Shot,
  subtitles,
} from './overlay'
import { score } from './score'
import { sources } from './stock'
import { at, series, stats, take } from './take'

const capture = `${work}/capture.mkv`
const ui = (
  from: string,
  to: string,
  max: number,
  title: string,
  detail: string,
  options: Partial<Shot> & { fromEnd?: boolean } = {}
): Shot => {
  const start = at(from)
  const end = at(to)
  const seconds = Math.floor(Math.min(end - start, max) * 60) / 60
  return {
    source: capture,
    start: options.fromEnd ? end - seconds : start,
    seconds,
    kind: 'ui',
    title,
    detail,
    ...(options.stopwatch ? { stopwatch: true } : {}),
  }
}
const stock = (
  index: number,
  start: number,
  seconds: number,
  title: string,
  options: Partial<Shot> = {}
): Shot => {
  const source = sources[index]
  if (!source) throw new Error(`Missing stock clip ${index}`)
  return { source, start, seconds, kind: 'stock', title, ...options }
}
const trim = (shot: Shot, seconds: number, fromEnd = false): Shot => ({
  ...shot,
  start: fromEnd ? shot.start + shot.seconds - seconds : shot.start,
  seconds: Math.min(seconds, shot.seconds),
})

const lapseStart = at('export') + 2.4
const lapseSpeed = Math.max(1, Math.round((at('result') - lapseStart) / 3.2))
const shots = {
  open: {
    ...ui(
      'open',
      'import',
      2.6,
      'Abre y edita',
      `Lista para crear en ${Math.round(take.interactiveMs)} ms`
    ),
    hud: false,
  },
  import: ui(
    'import',
    'preparing',
    4.6,
    'Seis clips 4K',
    'Originales 3840 × 2160 · Miniaturas en segundos'
  ),
  proxies: ui(
    'proxies',
    'play',
    1.5,
    `Vista previa lista en ${Math.round(take.proxiesSeconds)} s`,
    'Espera recortada · La exportación usa los originales 4K'
  ),
  play: ui(
    'play',
    'scrub',
    3.6,
    'Dale al play',
    `Arranca en ${Math.round(take.playheadMs)} ms`
  ),
  scrub: ui(
    'scrub',
    'split',
    3.6,
    'Recorre la línea de tiempo',
    'Cualquier fotograma, al instante'
  ),
  split: ui(
    'split',
    'transition',
    4.6,
    'Divide. Borra. Deshaz.',
    'La línea de tiempo se ajusta sola'
  ),
  transition: ui(
    'transition',
    'filter',
    4.0,
    'Cambia de escena',
    'Transición de barrido',
    { fromEnd: true }
  ),
  filter: ui('filter', 'text', 4.0, 'Cambia el color', 'De B/N a vívido', {
    fromEnd: true,
  }),
  text: ui(
    'text',
    'exportSettings',
    5.0,
    'Texto en movimiento',
    'Animación de entrada · Escritura',
    { fromEnd: true }
  ),
  settings: ui(
    'exportSettings',
    'export',
    2.4,
    `Exporta en ${take.resolution}`,
    'H.264 · 30 fps · Desde los originales 4K'
  ),
  exportLive: ui(
    'export',
    'result',
    2.4,
    `Exportando en ${take.resolution}`,
    '',
    { stopwatch: true }
  ),
  exportLapse: {
    source: capture,
    start: lapseStart,
    seconds: Math.floor(((at('result') - lapseStart) / lapseSpeed) * 60) / 60,
    speed: lapseSpeed,
    kind: 'ui',
    title: `Exportando en ${take.resolution}`,
    stopwatch: true,
    badge: `Acelerado ×${lapseSpeed} · El cronómetro marca el tiempo real`,
  } satisfies Shot,
  result: {
    source: capture,
    start: at('result') + 0.2,
    seconds: 3.0,
    kind: 'ui',
    title: resultText(),
    detail: `${take.resolution} en ${decimal(take.elapsedSeconds, 1)} s · ${Math.round(take.timelineSeconds)} s de video`,
  } satisfies Shot,
}
const typescript = stock(1, 1, 3.4, 'Todo nuestro código es TypeScript.', {
  narrowTitle: 'Todo nuestro\\Ncódigo es\\NTypeScript.',
  detail: 'Sin Rust, sin C++, sin ffmpeg.',
  size: 'medium',
})
const hardware = stock(
  5,
  1,
  3.6,
  'El trabajo pesado lo hacen tu GPU\\Ny los chips de video de tu computador.',
  {
    narrowTitle:
      'El trabajo pesado\\Nlo hacen tu GPU\\Ny los chips de video\\Nde tu computador.',
    size: 'medium',
  }
)
const closing = stock(
  3,
  2,
  3.8,
  'No siempre hay que bajar en la pila\\Npara tener rendimiento de primera clase.',
  {
    narrowTitle:
      'No siempre hay que\\Nbajar en la pila\\Npara tener\\Nrendimiento de\\Nprimera clase.',
    size: 'medium',
  }
)
const end: Shot = {
  ...stock(2, 1, 4.2, 'Gratis. Open source. Sin instalar.', {
    narrowTitle: 'Gratis.\\NOpen source.\\NSin instalar.',
    detail: 'trimo-editor.nyv.app',
  }),
  kind: 'end',
}

const edits: (Format & { shots: Shot[] })[] = [
  {
    name: 'trimo-landing',
    w: 1920,
    h: 1080,
    shots: [
      stock(0, 1, 2.2, 'Edita 4K en una pestaña.', {
        detail: 'Chrome · CPU limitada 4× · Números medidos en esta toma',
      }),
      shots.open,
      shots.import,
      shots.proxies,
      shots.play,
      shots.scrub,
      shots.split,
      shots.transition,
      shots.filter,
      shots.text,
      typescript,
      hardware,
      shots.settings,
      shots.exportLive,
      shots.exportLapse,
      shots.result,
      closing,
      end,
    ],
  },
  {
    name: 'trimo-vertical',
    w: 1080,
    h: 1920,
    shots: [
      {
        ...trim(shots.play, 2.0),
        title: '¿Editar video 4K\\Nen una pestaña?',
        detail: 'Números medidos en esta toma',
      },
      trim(shots.scrub, 2.4),
      trim(shots.split, 3.0),
      trim(shots.filter, 2.2, true),
      trim(shots.text, 2.4, true),
      { ...typescript, seconds: 2.8 },
      { ...hardware, seconds: 3.0 },
      { ...shots.exportLapse, title: `Exporta en ${take.resolution}` },
      { ...shots.result, seconds: 2.6 },
      { ...closing, seconds: 3.2 },
      { ...end, seconds: 2.8 },
    ],
  },
  {
    name: 'trimo-linkedin',
    w: 1080,
    h: 1350,
    shots: [
      stock(0, 1, 2.4, 'Edición 4K en\\Nuna pestaña', {
        detail: 'CPU limitada 4×',
      }),
      trim(shots.open, 2.2),
      trim(shots.import, 3.0),
      shots.proxies,
      shots.play,
      trim(shots.scrub, 2.4),
      trim(shots.split, 4.0),
      trim(shots.transition, 3.2, true),
      trim(shots.text, 3.6, true),
      { ...typescript, seconds: 3.2 },
      { ...hardware, seconds: 3.4 },
      trim(shots.exportLive, 1.8),
      shots.exportLapse,
      shots.result,
      { ...closing, seconds: 3.4 },
      { ...end, seconds: 3.6 },
    ],
  },
]

const background = '0x0B1320'
const filters = (format: Format, shot: Shot) => {
  const speed = shot.speed ? `setpts=(PTS-STARTPTS)/${shot.speed},` : ''
  if (shot.kind === 'ui' && format.h === 1920)
    return `${speed}split=2[a][b];[a]crop=1092:660:394:58,scale=1000:604,pad=1080:1920:40:640:color=${background}[back];[b]crop=1920:270:0:712,scale=1000:140[strip];[back][strip]overlay=(W-w)/2:1290,`
  if (shot.kind === 'ui') {
    const inner = format.w === 1920 ? 1536 : 1032
    const y = format.w === 1920 ? 54 : 415
    return `${speed}scale=${inner}:-2,pad=${format.w}:${format.h}:(ow-iw)/2:${y}:${background},`
  }
  return `scale=${format.w}:${format.h}:force_original_aspect_ratio=increase,crop=${format.w}:${format.h},drawbox=color=0x08121D@${shot.kind === 'end' ? '0.55' : '0.42'}:t=fill,`
}

const summary = Object.fromEntries(
  (['fps', 'cpuPercent', 'gpuPercent', 'tabPssBytes'] as const).map((key) => [
    key,
    {
      afterImport: stats(series(key, 'import', 'preparing')),
      editing: stats(series(key, 'proxies', 'exportSettings')),
      exporting: stats(series(key, 'export', 'result')),
    },
  ])
)

await Bun.write(
  `${work}/summary.json`,
  JSON.stringify({ take, ...summary }, null, 2)
)
console.log(take, summary)

for (const edit of edits) {
  if (process.argv.length > 2 && !process.argv.includes(edit.name)) continue
  const dir = `${work}/${edit.name}`
  await mkdir(dir, { recursive: true })
  const chunks: string[] = []
  for (const [index, shot] of edit.shots.entries()) {
    if (shot.seconds < 0.15) throw new Error(`Shot is too short: ${shot.title}`)
    const subtitle = `shot-${index}.ass`
    const chunk = `shot-${index}.mp4`
    await Bun.write(`${dir}/${subtitle}`, subtitles(edit, shot))
    const graph = `${filters(edit, shot)}setsar=1,fps=60,ass=${subtitle}`
    await Bun.$`ffmpeg -hide_banner -v error -y -threads 3 -ss ${shot.start} -t ${shot.seconds * (shot.speed ?? 1)} -i ${shot.source} -an -filter_complex_threads 2 -filter_complex ${graph} -t ${shot.seconds} -c:v libx264 -preset veryfast -crf 18 -threads 4 -pix_fmt yuv420p ${chunk}`.cwd(
      dir
    )
    chunks.push(`file '${basename(chunk)}'`)
  }
  await Bun.write(`${dir}/shots.txt`, chunks.join('\n'))
  await Bun.write(
    `${dir}/score.wav`,
    score(edit.shots.reduce((total, shot) => total + shot.seconds, 0))
  )
  await Bun.$`ffmpeg -hide_banner -v error -y -f concat -safe 0 -i shots.txt -i score.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:a aac -b:a 160k -ar 48000 -shortest -movflags +faststart ${output}/${edit.name}.mp4`.cwd(
    dir
  )
}
