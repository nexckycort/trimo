import { Schema } from 'effect'
import { isCaption } from './captions.ts'
import { isDecoration } from './decorations.ts'
import { addProjectFont, isImportedFont } from './font-library.ts'
import { evaluateTextPlacement } from './keyframes.ts'
import { normalizeRotation } from './overlays.ts'
import {
  type ImportedFont,
  type Project,
  TextAlign,
  TextAnimation,
  TextLoop,
  TextBox,
  type TextOverlay,
  TextStroke,
} from './project.ts'
import { shiftsForWords, wrapWidthOf } from './text-block-reflow.ts'
import { blockMembers, insideCanvas, turnAround } from './text-block.ts'
import { estimateTextSize } from './text-metrics.ts'
import { layerText, type TextBlockLayer } from './text-template-layers.ts'
import { SYSTEM_FONT, textLoopOf, textRotationOf } from './text.ts'
import { clamp } from './timeline.ts'

const FILLED_WIDTH = 0.94

export type TextBlockOptions = {
  timeUs: number
  placeholder?: string
  fonts?: readonly ImportedFont[]
}

export const applyTextBlock = (
  project: Project,
  textId: string,
  template: readonly TextBlockLayer[],
  options: TextBlockOptions
): Project => {
  const original = centered(template)
  const selected = project.texts.find((text) => text.id === textId)
  const slots = original.flatMap((layer, index) =>
    layer.kind === 'blockText' ? [index] : []
  )
  if (!selected || isCaption(selected) || slots.length === 0) return project
  const members = blockMembers(project.texts, textId)
  const words = fillSlots(
    slots.length,
    members.map((member) => ownWords(member, options.placeholder))
  )
  const aspect = project.canvas.width / project.canvas.height
  const scale = fillScale(original, aspect)
  const layers = withRoomFor(
    original,
    original.map((_, index) => words[slots.indexOf(index)]?.text),
    wrapWidthOf(aspect) / (scale * largestZoom(selected, options.timeUs))
  )
  const fonts = fontsFor(project, layers, options.fonts ?? [])
  if (
    isTextBlockApplied(members, layers, fonts.idOf) &&
    hasSampleWords(members, layers, options.placeholder) &&
    hasLayout(members, layers, options.timeUs, aspect)
  )
    return fonts.project
  const ids = layerIds(project, members, selected, layers)
  const place = placer(
    project,
    members,
    selected,
    layers,
    options.timeUs,
    scale
  )
  const next = layers.map((layer, index): TextOverlay => {
    const own = words[slots.indexOf(index)]
    const look = layerText(layer)
    return {
      id: ids[index]!,
      block: selected.block ?? textId,
      startUs: selected.startUs,
      endUs: selected.endUs,
      ...look,
      font: fonts.idOf(look.font),
      ...(own && { text: own.text }),
      ...(own && own.spans && { spans: own.spans }),
      ...(!own && layer.kind === 'blockText' && { sample: true }),
      color: layer.color,
      stroke: layer.stroke,
      shadow: layer.shadow,
      animIn: layer.animIn,
      animOut: layer.animOut,
      ...(layer.animLoop.kind !== 'none' && { animLoop: layer.animLoop }),
      ...(layer.rotation !== 0 && { rotation: layer.rotation }),
      ...place(layer),
    }
  })
  const at = project.texts.indexOf(members[0]!)
  const others = (texts: readonly TextOverlay[]) =>
    texts.filter((text) => !members.includes(text))
  return {
    ...fonts.project,
    texts: [
      ...others(project.texts.slice(0, at)),
      ...insideCanvas(next),
      ...others(project.texts.slice(at)),
    ],
  }
}

const centered = (layers: readonly TextBlockLayer[]) => {
  const center = centerOf(textBlockBounds(layers))
  return layers.map((layer) => ({
    ...layer,
    x: layer.x - center.x,
    y: layer.y - center.y,
  }))
}

const largestZoom = (text: TextOverlay, timeUs: number) =>
  text.keyframes.length === 0
    ? 1
    : Math.max(...text.keyframes.map((keyframe) => keyframe.size)) /
      evaluateTextPlacement(text, timeUs).size

const fillScale = (layers: readonly TextBlockLayer[], aspect: number) => {
  const bounds = textBlockBounds(layers)
  return Math.min(1, (FILLED_WIDTH * aspect) / (bounds.right - bounds.left))
}

const withRoomFor = (
  layers: readonly TextBlockLayer[],
  words: readonly (string | undefined)[],
  wrapWidth: number
) =>
  centered(
    words.reduce<readonly TextBlockLayer[]>((current, own, index) => {
      if (own === undefined) return current
      const written = words.slice(0, index)
      const shifts = shiftsForWords(
        current.map((layer, at) => withWords(layer, written[at])),
        index,
        own,
        wrapWidth
      )
      return shifts
        ? current.map((layer, at) => movedBy(layer, shifts[at]))
        : current
    }, layers)
  )

const withWords = (layer: TextBlockLayer, words: string | undefined) => {
  const look = layerText(layer)
  return { ...layer, ...look, text: words ?? look.text }
}

const movedBy = (
  layer: TextBlockLayer,
  shift: { x: number; y: number } | undefined
) => (shift ? { ...layer, x: layer.x + shift.x, y: layer.y + shift.y } : layer)

const centerOf = (bounds: TextBlockBounds) => ({
  x: (bounds.left + bounds.right) / 2,
  y: (bounds.top + bounds.bottom) / 2,
})

const hasSampleWords = (
  members: readonly TextOverlay[],
  layers: readonly TextBlockLayer[],
  placeholder: string | undefined
) =>
  layers.every((layer, index) => {
    const member = members[index]
    return (
      layer.kind === 'decoration' ||
      (member !== undefined &&
        (ownWords(member, placeholder) !== 'sample' ||
          member.text === layer.words))
    )
  })

const SAME_PLACE = 1e-4

const hasLayout = (
  members: readonly TextOverlay[],
  layers: readonly TextBlockLayer[],
  timeUs: number,
  aspect: number
) => {
  const placed = members.map((member) => ({
    ...evaluateTextPlacement(member, timeUs),
    rotation: textRotationOf(member),
  }))
  const [lead] = placed
  const [first] = layers
  if (!lead || !first) return false
  const scale = lead.size / first.size
  const turn = lead.rotation - first.rotation
  return layers.every((layer, index) => {
    const member = placed[index]
    if (!member) return false
    const spot = turnAround(
      {
        x: lead.x + ((layer.x - first.x) * scale) / aspect,
        y: lead.y + (layer.y - first.y) * scale,
      },
      lead,
      turn,
      aspect
    )
    return [
      member.x - spot.x,
      member.y - spot.y,
      member.size - layer.size * scale,
      normalizeRotation(member.rotation - layer.rotation - turn) / 360,
    ].every((difference) => Math.abs(difference) < SAME_PLACE)
  })
}

type Words = Pick<TextOverlay, 'text' | 'spans'>

const ownWords = (
  member: TextOverlay,
  placeholder: string | undefined
): Words | 'sample' | 'decoration' => {
  if (isDecoration(member)) return 'decoration'
  if (member.sample || !member.text.trim() || member.text === placeholder)
    return 'sample'
  return member
}

const fillSlots = (
  count: number,
  members: readonly (Words | 'sample' | 'decoration')[]
): (Words | undefined)[] => {
  const written = members.filter((words) => words !== 'decoration')
  const kept = Array.from({ length: count }, (_, index) => {
    const words = written[index]
    return words === 'sample' ? undefined : words
  })
  const extra = written
    .slice(count)
    .flatMap((words) => (words === 'sample' ? [] : [words]))
  const filled = kept.map((words) => words ?? extra.shift())
  if (extra.length === 0) return filled
  return filled.map((words, index) =>
    index === count - 1
      ? { text: [words, ...extra].map((part) => part?.text).join('\n') }
      : words
  )
}

const layerIds = (
  project: Project,
  members: readonly TextOverlay[],
  selected: TextOverlay,
  layers: readonly TextBlockLayer[]
) => {
  const count = layers.filter((layer) => layer.kind === 'blockText').length
  const texts = members
    .filter((member) => member === selected || !isDecoration(member))
    .map((member) => member.id)
  const wordIds = texts.slice(0, count).includes(selected.id)
    ? texts.slice(0, count)
    : [...texts.slice(0, count - 1), selected.id]
  const taken = new Set(project.texts.map((text) => text.id))
  const fresh = (index: number): string => {
    const id = `${selected.id}-${index}`
    if (taken.has(id)) return fresh(index + layers.length)
    taken.add(id)
    return id
  }
  const reused = [...wordIds]
  return layers.map((layer, index) =>
    layer.kind === 'blockText' ? (reused.shift() ?? fresh(index)) : fresh(index)
  )
}

const placer = (
  project: Project,
  members: readonly TextOverlay[],
  selected: TextOverlay,
  layers: readonly TextBlockLayer[],
  timeUs: number,
  scale: number
) => {
  const aspect = project.canvas.width / project.canvas.height
  const bounds = textBlockBounds(layers)
  const centerAt = (atUs: number) => {
    const center = centerOf(
      boundsOf(
        members.map((member) => {
          const placement = evaluateTextPlacement(member, atUs)
          return {
            ...member,
            ...placement,
            x: placement.x * aspect,
            rotation: textRotationOf(member),
          }
        })
      )
    )
    return { x: center.x / aspect, y: center.y }
  }
  const center = centerAt(timeUs)
  const middle = {
    x: inside(
      center.x,
      (-bounds.left * scale) / aspect,
      (bounds.right * scale) / aspect
    ),
    y: inside(center.y, -bounds.top * scale, bounds.bottom * scale),
  }
  const size = evaluateTextPlacement(selected, timeUs).size
  const at = (
    layer: TextBlockLayer,
    spot: { x: number; y: number },
    zoom: number
  ) => ({
    x: spot.x + (layer.x * zoom) / aspect,
    y: spot.y + layer.y * zoom,
    size: layer.size * zoom,
  })
  return (layer: TextBlockLayer) => ({
    ...at(layer, middle, scale),
    keyframes: selected.keyframes.map((keyframe) => {
      const then = centerAt(selected.startUs + keyframe.offsetUs)
      return {
        ...keyframe,
        ...at(
          layer,
          {
            x: then.x + middle.x - center.x,
            y: then.y + middle.y - center.y,
          },
          (scale * keyframe.size) / size
        ),
      }
    }),
  })
}

const inside = (value: number, before: number, after: number) =>
  before + after >= 1 ? value : clamp(value, before, 1 - after)

const fontsFor = (
  project: Project,
  layers: readonly TextBlockLayer[],
  library: readonly ImportedFont[]
) => {
  const used = new Set(layers.map((layer) => layerText(layer).font))
  const next = library
    .filter((font) => used.has(font.id))
    .reduce(addProjectFont, project)
  return {
    project: next,
    idOf: (font: string) =>
      isImportedFont(font) && !next.fonts?.[font] ? SYSTEM_FONT : font,
  }
}

export type TextBlockBounds = {
  left: number
  top: number
  right: number
  bottom: number
}

type Boxed = Pick<
  TextOverlay,
  'x' | 'y' | 'size' | 'font' | 'text' | 'background'
> & { rotation: number }

const boundsOf = (items: readonly Boxed[]): TextBlockBounds => {
  const boxes = items.map((item) => {
    const size = estimateTextSize(item)
    const angle = (item.rotation * Math.PI) / 180
    const cos = Math.abs(Math.cos(angle))
    const sin = Math.abs(Math.sin(angle))
    return {
      x: item.x,
      y: item.y,
      halfWidth: (size.width * cos + size.height * sin) / 2,
      halfHeight: (size.height * cos + size.width * sin) / 2,
    }
  })
  return {
    left: Math.min(...boxes.map((box) => box.x - box.halfWidth)),
    top: Math.min(...boxes.map((box) => box.y - box.halfHeight)),
    right: Math.max(...boxes.map((box) => box.x + box.halfWidth)),
    bottom: Math.max(...boxes.map((box) => box.y + box.halfHeight)),
  }
}

export const textBlockBounds = (layers: readonly TextBlockLayer[]) =>
  boundsOf(layers.map((layer) => ({ ...layer, ...layerText(layer) })))

const BlockLook = Schema.Struct({
  text: Schema.String,
  font: Schema.String,
  color: Schema.String,
  background: Schema.Boolean,
  align: TextAlign,
  box: Schema.optionalKey(TextBox),
  stroke: Schema.NullOr(TextStroke),
  shadow: Schema.Boolean,
  animIn: TextAnimation,
  animOut: TextAnimation,
  animLoop: TextLoop,
})
const sameLooks = Schema.toEquivalence(Schema.Array(BlockLook))

export const isTextBlockApplied = (
  members: readonly TextOverlay[],
  layers: readonly TextBlockLayer[],
  fontOf = (font: string) => font
) =>
  members[0]?.block !== undefined &&
  sameLooks(
    members.map((member) =>
      blockLook({ ...member, animLoop: textLoopOf(member) })
    ),
    layers.map((layer) => {
      const look = layerText(layer)
      return blockLook({ ...layer, ...look, font: fontOf(look.font) })
    })
  )

const blockLook = (
  look: Omit<typeof BlockLook.Type, 'box'> & { box?: TextBox }
) => ({
  text: isDecoration(look) ? look.text : '',
  font: look.font,
  color: look.color,
  background: look.background,
  align: look.align,
  ...(look.box && { box: look.box }),
  stroke: look.stroke,
  shadow: look.shadow,
  animIn: look.animIn,
  animOut: look.animOut,
  animLoop: look.animLoop,
})
