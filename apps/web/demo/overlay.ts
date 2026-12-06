import { captureSeconds, readout, take, throttle } from './take'

export type Format = {
  name: string
  w: number
  h: number
}

export type Shot = {
  source: string
  start: number
  seconds: number
  speed?: number
  kind: 'stock' | 'ui' | 'end'
  title: string
  narrowTitle?: string
  detail?: string
  size?: 'large' | 'medium'
  stopwatch?: boolean
  badge?: string
  hud?: boolean
}

const white = 'FFFFFF'
const mint = 'B7FBC5'
const sand = 'DDD4C0'

export const decimal = (value: number, places: number) =>
  value.toFixed(places).replace('.', ',')

export const resultText = () => `${decimal(take.realtime, 2)}× tiempo real`

const stamp = (t: number) => {
  const centiseconds = Math.max(0, Math.round(t * 100))
  return `0:${String(Math.floor(centiseconds / 6000)).padStart(2, '0')}:${String(Math.floor(centiseconds / 100) % 60).padStart(2, '0')}.${String(centiseconds % 100).padStart(2, '0')}`
}

const line = (
  start: number,
  end: number,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  options: {
    bold?: boolean
    style?: string
    fade?: boolean
    align?: number
  } = {}
) =>
  `Dialogue: 0,${stamp(start)},${stamp(end)},${options.style ?? 'Text'},,0,0,0,,{\\an${options.align ?? 8}\\pos(${Math.floor(x)},${Math.floor(y)})\\fs${size}\\b${options.bold === false ? 0 : 1}\\1c&H${color}&${options.fade === false ? '' : '\\fad(90,0)'}}${text}`

const memory = (bytes: number | null) => {
  if (bytes === null) return '—'
  const megabytes = bytes / 1e6
  return megabytes >= 1000
    ? `${decimal(megabytes / 1000, 2)} GB`
    : `${Math.round(megabytes)} MB`
}

const hudItems = (seconds: number) => {
  const values = readout(seconds)
  return [
    `CPU limitada ${throttle}×`,
    `${values.fps === null ? '—' : Math.round(values.fps)} FPS`,
    `RAM pestaña ${memory(values.tabPssBytes)}`,
    `CPU Chrome ${values.cpuPercent === null ? '—' : Math.round(values.cpuPercent)} %`,
    ...(values.gpuPercent === null
      ? []
      : [`GPU ${Math.round(values.gpuPercent)} %`]),
  ]
}

const layout = (format: Format) => {
  if (format.h === 1920)
    return { title: 250, detail: 344, size: 76, hud: 490, hudSize: 32 }
  if (format.h === 1350)
    return { title: 222, detail: 296, size: 60, hud: 1028, hudSize: 28 }
  return { title: 918, detail: 984, size: 60, hud: 62, hudSize: 21 }
}

const editorLines = (format: Format, shot: Shot, seconds: number) => {
  const place = layout(format)
  const narrow = format.w <= 1080
  const step = shot.speed ? 0.25 : 0.5
  const hud = Array.from(
    { length: Math.ceil(shot.seconds / step) },
    (_, index) => {
      const from = index * step
      const items =
        shot.hud === false
          ? [`CPU limitada ${throttle}×`]
          : hudItems(shot.start + (from + step) * (shot.speed ?? 1))
      const text = narrow
        ? [items.slice(0, 2), items.slice(2)]
            .filter((row) => row.length)
            .map((row) => row.join('  ·  '))
            .join('\\N')
        : items.join('   ·   ')
      return line(
        from,
        Math.min(seconds, from + step),
        text,
        format.w / 2,
        place.hud,
        place.hudSize,
        white,
        { style: 'Hud', fade: false, bold: false }
      )
    }
  )
  const stopwatch = shot.stopwatch
    ? Array.from({ length: Math.ceil(shot.seconds * 20) }, (_, index) => {
        const from = index / 20
        const exportStart = captureSeconds(take.exportStartMs)
        const elapsed = Math.min(
          take.elapsedSeconds,
          Math.max(0, shot.start + from * (shot.speed ?? 1) - exportStart)
        )
        const done = elapsed >= take.elapsedSeconds
        return line(
          from,
          Math.min(seconds, from + 0.05),
          done
            ? `${take.resolution} en ${decimal(take.elapsedSeconds, 1)} s · ${resultText()}`
            : `${decimal(elapsed, 1)} s`,
          format.w / 2,
          place.detail,
          done ? place.size * 0.6 : place.size * 0.9,
          mint,
          { fade: false }
        )
      })
    : []
  return [...hud, ...stopwatch]
}

export const subtitles = (format: Format, shot: Shot) => {
  const narrow = format.w <= 1080
  const place = layout(format)
  const editorShot = shot.kind === 'ui'
  const final = shot.kind === 'end'
  const size = editorShot
    ? place.size
    : shot.size === 'medium'
      ? narrow
        ? 70
        : 78
      : narrow
        ? 95
        : final
          ? 96
          : 114
  const title = narrow && shot.narrowTitle ? shot.narrowTitle : shot.title
  const rows = title.split('\\N').length
  const y = editorShot
    ? place.title
    : format.h * (final ? 0.46 : 0.56) - (rows - 1) * size * 0.6
  const detailY = editorShot
    ? place.detail + (rows - 1) * size * 1.15
    : y + rows * size * 1.2 + 10
  const end = shot.seconds
  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${format.w}`,
    `PlayResY: ${format.h}`,
    'ScaledBorderAndShadow: yes',
    'WrapStyle: 2',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Text,DejaVu Sans,40,&H00FFFFFF,&H000000FF,&H600B1118,&H60101620,-1,0,0,0,100,100,0,0,1,2,3,8,40,40,10,1',
    'Style: Hud,DejaVu Sans,24,&H00FFFFFF,&H000000FF,&H30140D0B,&H00000000,0,0,0,0,100,100,0,0,3,9,0,8,40,40,10,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    line(
      0,
      end,
      'T R I M O',
      format.w / 2,
      editorShot && !narrow ? 16 : format.h * 0.095,
      narrow ? 32 : 26,
      mint
    ),
    line(0, end, title, format.w / 2, y, size, white),
    ...(shot.detail && !shot.stopwatch
      ? [
          line(
            0,
            end,
            shot.detail,
            format.w / 2,
            detailY,
            narrow ? 34 : 36,
            editorShot ? sand : mint,
            { bold: false }
          ),
        ]
      : []),
    ...(shot.badge
      ? [
          line(
            0,
            end,
            shot.badge,
            narrow ? format.w / 2 : 1728,
            narrow ? place.hud + place.hudSize * 2.5 + 26 : 14,
            narrow ? place.hudSize : 20,
            mint,
            { style: 'Hud', bold: false, align: narrow ? 8 : 9 }
          ),
        ]
      : []),
    ...(editorShot ? editorLines(format, shot, end) : []),
    '',
  ].join('\n')
}
