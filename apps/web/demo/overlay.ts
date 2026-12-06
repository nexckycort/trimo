import { themes } from '@trimo/theme'

export type Format = { name: string; w: number; h: number }

export type Chip = { key: string; action: string; seconds: number }

export type Overlay = {
  seconds: number
  text?: string
  accent?: string
  badge?: string
  note?: string
  chips?: Chip[]
  end?: { lines: string[]; url: string; tagline: string; beat: number }
}

const color = (hex: string, alpha = 0) =>
  `&H${alpha.toString(16).padStart(2, '0').toUpperCase()}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase()

const palette = themes.dark
const ink = color(palette.background)
const white = color(palette.foreground)
const blue = color(palette.primary)

const stamp = (t: number) => {
  const centiseconds = Math.max(0, Math.round(t * 100))
  return `0:${String(Math.floor(centiseconds / 6000)).padStart(2, '0')}:${String(Math.floor(centiseconds / 100) % 60).padStart(2, '0')}.${String(centiseconds % 100).padStart(2, '0')}`
}

const event = (
  style: string,
  start: number,
  end: number,
  tags: string,
  text: string
) =>
  `Dialogue: 0,${stamp(start)},${stamp(end)},${style},,0,0,0,,{${tags}}${text}`

const pop = '\\fscx128\\fscy128\\t(0,130,\\fscx100\\fscy100)\\fad(50,0)'

const layout = (format: Format) => {
  if (format.h === 1920)
    return {
      band: 196,
      textSize: 100,
      chipY: 1745,
      chipSize: 64,
      badgeY: 404,
      note: 1868,
      small: 34,
    }
  if (format.h === 1350)
    return {
      band: 131,
      textSize: 76,
      chipY: 1300,
      chipSize: 52,
      badgeY: 268,
      note: 1318,
      small: 28,
    }
  return {
    band: 0,
    textSize: 84,
    chipY: 1030,
    chipSize: 50,
    badgeY: 22,
    note: 1052,
    small: 26,
  }
}

export const subtitles = (format: Format, overlay: Overlay) => {
  const place = layout(format)
  const end = overlay.seconds
  const center = format.w / 2
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${format.w}`,
    `PlayResY: ${format.h}`,
    'ScaledBorderAndShadow: yes',
    'WrapStyle: 2',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Kinetic,Fira Sans Condensed Heavy,80,${white},${white},${ink},${ink},0,0,0,0,100,100,0,0,3,16,0,8,30,30,10,1`,
    `Style: Accent,Fira Sans Condensed Heavy,80,${white},${white},${blue},${blue},0,0,0,0,100,100,0,0,3,16,0,8,30,30,10,1`,
    `Style: Key,DejaVu Sans,60,${ink},${ink},${white},${white},-1,0,0,0,100,100,0,0,3,14,0,5,10,10,10,1`,
    `Style: Label,Fira Sans Condensed Heavy,60,${white},${white},${ink},${ink},0,0,0,0,100,100,0,0,3,14,0,5,10,10,10,1`,
    `Style: Badge,DejaVu Sans,26,${white},${white},${color(palette.background, 0x30)},${color(palette.background, 0x30)},-1,0,0,0,100,100,0,0,3,9,0,9,20,20,10,1`,
    `Style: Plain,Fira Sans Condensed Heavy,80,${white},${white},${color(palette.background, 0x60)},${color(palette.background, 0x60)},0,0,0,0,100,100,0,0,1,3,4,5,40,40,10,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]
  const textRows = overlay.text?.split('\\N').length ?? 0
  const rows = textRows + (overlay.accent?.split('\\N').length ?? 0)
  const pitch = place.textSize * 1.32
  const top = place.band ? place.band - (rows * pitch) / 2 + 14 : 46
  const lines = [
    ...(overlay.text
      ? kinetic(overlay.text, 'Kinetic', 0, end, center, top, place.textSize)
      : []),
    ...(overlay.accent
      ? kinetic(
          overlay.accent,
          'Accent',
          0.12,
          end,
          center,
          top + textRows * pitch,
          place.textSize
        )
      : []),
    ...(overlay.badge
      ? [
          event(
            'Badge',
            0,
            end,
            `\\an9\\pos(${format.w - 22},${place.badgeY})\\fs${place.small}`,
            overlay.badge
          ),
        ]
      : []),
    ...(overlay.note
      ? [
          event(
            'Badge',
            0,
            end,
            `\\an2\\pos(${center},${place.note})\\fs${place.small}`,
            overlay.note
          ),
        ]
      : []),
    ...chips(overlay.chips ?? [], end, center, place.chipY, place.chipSize),
    ...(overlay.end ? endCard(format, overlay.end, end) : []),
  ]
  return [...header, ...lines, ''].join('\n')
}

const kinetic = (
  text: string,
  style: string,
  delay: number,
  end: number,
  x: number,
  y: number,
  size: number
) =>
  text
    .split('\\N')
    .map((row, index) =>
      event(
        style,
        delay + index * 0.08,
        end,
        `\\an8\\pos(${x},${Math.round(y + index * size * 1.32)})\\fs${size}${pop}`,
        row
      )
    )

const chips = (
  items: Chip[],
  end: number,
  x: number,
  y: number,
  size: number
) =>
  items.flatMap((chip, index) => {
    const next = items[index + 1]?.seconds ?? Number.POSITIVE_INFINITY
    const until = Math.min(end, chip.seconds + 0.8, next)
    if (until <= chip.seconds) return []
    const keyWidth = chip.key.length * size * 0.62 + size * 0.5
    const labelWidth = chip.action.length * size * 0.42
    const left = x - (keyWidth + labelWidth + size * 0.5) / 2
    return [
      event(
        'Key',
        chip.seconds,
        until,
        `\\an5\\pos(${Math.round(left + keyWidth / 2)},${y})\\fs${size}${pop}`,
        chip.key
      ),
      event(
        'Label',
        chip.seconds + 0.03,
        until,
        `\\an5\\pos(${Math.round(left + keyWidth + size * 0.5 + labelWidth / 2)},${y})\\fs${Math.round(size * 0.82)}${pop}`,
        chip.action
      ),
    ]
  })

const endCard = (
  format: Format,
  card: NonNullable<Overlay['end']>,
  end: number
) => {
  const narrow = format.w <= 1080
  const size = narrow ? 82 : 92
  const top = format.h * (narrow ? 0.3 : 0.22)
  const step = size * 1.45
  const facts = card.lines.map((line, index) =>
    event(
      'Plain',
      index * card.beat,
      end,
      `\\an5\\pos(${format.w / 2},${Math.round(top + index * step)})\\fs${size}${pop}`,
      line
    )
  )
  const after = card.lines.length * card.beat
  return [
    ...facts,
    event(
      'Accent',
      after,
      end,
      `\\an5\\pos(${format.w / 2},${Math.round(top + card.lines.length * step + size * 0.5)})\\fs${Math.round(size * 0.92)}${pop}`,
      card.url
    ),
    event(
      'Plain',
      after + 0.15,
      end,
      `\\an5\\pos(${format.w / 2},${Math.round(top + card.lines.length * step + size * 1.85)})\\fs${Math.round(size * 0.6)}\\fad(120,0)`,
      card.tagline
    ),
  ]
}
