import { isDecoration } from './decorations.ts'
import {
  toEngineTimeline,
  type EngineAudio,
  type EngineOverlay,
  type EngineSegment,
  type EngineText,
  type EngineTimeline,
} from './engine.ts'
import type { Project } from './project.ts'
import { audioClipDurationUs } from './timeline.ts'

export type FcpxmlOptions = {
  name: string
  mediaName: (uri: string) => string
  mediaFolder?: string
}

type Xml = {
  tag: string
  attrs: Readonly<Record<string, string | number | undefined>>
  children?: readonly Xml[]
  text?: string
}

type Spine = {
  segment: EngineSegment | null
  fromUs: number
  toUs: number
  sourceUs: number
  from: number
  to: number
  source: number
}

const US_PER_SECOND = 1_000_000
const CROSS_DISSOLVE_UID = 'FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265'
const BASIC_TITLE_UID =
  '.../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti'

export const toFcpxmlProject = (project: Project, options: FcpxmlOptions) =>
  toFcpxml(
    toEngineTimeline(project, {}, {}, { staticTransforms: true }),
    options
  )

export const toFcpxml = (
  timeline: EngineTimeline,
  options: FcpxmlOptions
): string => {
  const fps = timeline.canvas.fps
  const frames = (us: number) => Math.round((us * fps) / US_PER_SECOND)
  const time = (count: number) => {
    if (count === 0) return '0s'
    const divisor = gcd(Math.abs(count), fps)
    const denominator = fps / divisor
    return denominator === 1
      ? `${count / divisor}s`
      : `${count / divisor}/${denominator}s`
  }
  const folder = options.mediaFolder ?? 'Media'
  const assets = assetTable(timeline)
  const spine = spineOf(timeline, frames)
  const anchor = (startUs: number) =>
    spine.findLast((item) => item.fromUs <= startUs) ?? spine[0]
  const connect = (
    startUs: number,
    endUs: number,
    lane: number
  ): Record<string, string | number> => {
    const parent = anchor(startUs)
    if (!parent) return { lane }
    return {
      lane,
      offset: time(parent.source + frames(startUs) - parent.from),
      duration: time(Math.max(1, frames(endUs) - frames(startUs))),
    }
  }
  const mediaNode = (
    uri: string,
    attrs: Record<string, string | number | undefined>,
    adjusts: readonly Xml[]
  ): Xml => {
    const asset = assets.byUri.get(uri)!
    return {
      tag: asset.kind === 'image' ? 'video' : 'asset-clip',
      attrs: { ref: asset.id, name: stem(options.mediaName(uri)), ...attrs },
      children: adjusts,
    }
  }
  const overlayLanes = lanesOf(
    timeline.overlays.map((item) => ({
      startUs: item.startUs,
      endUs: endOf(item),
    }))
  )
  const titles = timeline.texts.filter((text) => !isDecoration(text))
  const titleLanes = lanesOf(titles)
  const audioLanes = lanesOf(
    timeline.audio.map((item) => ({
      startUs: item.startUs,
      endUs: endOf(item),
    }))
  )
  const overlayCount = Math.max(0, ...overlayLanes)
  let styleId = 0

  const connected: [number, Xml][] = [
    ...timeline.overlays.map((overlay, index): [number, Xml] => [
      overlay.startUs,
      mediaNode(
        overlay.uri,
        {
          ...connect(overlay.startUs, endOf(overlay), overlayLanes[index]!),
          start: time(frames(overlay.inUs)),
        },
        [...volumeOf(overlay.volume), ...opacityOf(overlay.transform.opacity)]
      ),
    ]),
    ...titles.map((text, index): [number, Xml] => {
      const id = `ts${++styleId}`
      return [
        text.startUs,
        titleNode(
          text,
          id,
          timeline.canvas.height,
          connect(text.startUs, text.endUs, overlayCount + titleLanes[index]!)
        ),
      ]
    }),
    ...timeline.audio.map((clip, index): [number, Xml] => [
      clip.startUs,
      mediaNode(
        clip.uri,
        {
          ...connect(clip.startUs, endOf(clip), -audioLanes[index]!),
          start: time(clip.speed === 1 ? frames(clip.inUs) : 0),
        },
        [
          ...(clip.speed === 1
            ? []
            : [
                timeMapOf(
                  time(Math.max(1, frames(audioClipDurationUs(clip)))),
                  time(frames(clip.inUs)),
                  time(frames(clip.outUs))
                ),
              ]),
          ...volumeOf(clip.volume),
        ]
      ),
    ]),
  ]

  const spineNodes = spine.flatMap((item, index): Xml[] => {
    const segment = item.segment
    const children = connected
      .filter(([startUs]) => anchor(startUs) === item)
      .map(([, node]) => node)
    const duration = item.to - item.from
    if (!segment)
      return [
        {
          tag: 'gap',
          attrs: {
            name: 'Gap',
            offset: time(item.from),
            start: '0s',
            duration: time(duration),
          },
          children,
        },
      ]
    const retimed = segment.speed !== 1
    const node = mediaNode(
      segment.uri,
      {
        offset: time(item.from),
        start: time(item.source),
        duration: time(duration),
      },
      [
        ...(retimed
          ? [
              timeMapOf(
                time(duration),
                time(item.source),
                time(
                  frames(
                    item.sourceUs + (item.toUs - item.fromUs) * segment.speed
                  )
                )
              ),
            ]
          : []),
        ...volumeOf(segment.volume),
        ...opacityOf(segment.transform.opacity),
        ...children,
      ]
    )
    const next = spine[index + 1]
    const transition = segment.transition
    if (!next || !transition) return [node]
    const length = Math.max(1, frames(transition.durationUs))
    return [
      node,
      {
        tag: 'transition',
        attrs: {
          name: 'Cross Dissolve',
          offset: time(Math.max(0, item.to - Math.floor(length / 2))),
          duration: time(length),
        },
        children: [
          {
            tag: 'filter-video',
            attrs: { ref: 'rDissolve', name: 'Cross Dissolve' },
          },
        ],
      },
    ]
  })

  const total = frames(timeline.durationUs)
  const root: Xml = {
    tag: 'fcpxml',
    attrs: { version: '1.9' },
    children: [
      {
        tag: 'resources',
        attrs: {},
        children: [
          {
            tag: 'format',
            attrs: {
              id: 'rFormat',
              frameDuration: `1/${fps}s`,
              width: timeline.canvas.width,
              height: timeline.canvas.height,
              colorSpace: '1-1-1 (Rec. 709)',
            },
          },
          ...assets.list.map((asset) =>
            assetNode(asset, folder, options, time(frames(asset.durationUs)))
          ),
          {
            tag: 'effect',
            attrs: {
              id: 'rDissolve',
              name: 'Cross Dissolve',
              uid: CROSS_DISSOLVE_UID,
            },
          },
          ...(titles.length > 0
            ? [
                {
                  tag: 'effect',
                  attrs: {
                    id: 'rTitle',
                    name: 'Basic Title',
                    uid: BASIC_TITLE_UID,
                  },
                },
              ]
            : []),
        ],
      },
      {
        tag: 'library',
        attrs: {},
        children: [
          {
            tag: 'event',
            attrs: { name: options.name },
            children: [
              {
                tag: 'project',
                attrs: { name: options.name },
                children: [
                  {
                    tag: 'sequence',
                    attrs: {
                      format: 'rFormat',
                      duration: time(total),
                      tcStart: '0s',
                      tcFormat: 'NDF',
                      audioLayout: 'stereo',
                      audioRate: '48k',
                    },
                    children: [
                      { tag: 'spine', attrs: {}, children: spineNodes },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n${serialize(root, 0)}\n`
}

const timeMapOf = (duration: string, from: string, to: string): Xml => ({
  tag: 'timeMap',
  attrs: {},
  children: [
    { tag: 'timept', attrs: { time: '0s', value: from, interp: 'linear' } },
    { tag: 'timept', attrs: { time: duration, value: to, interp: 'linear' } },
  ],
})

const volumeOf = (volume: number): Xml[] =>
  volume === 1
    ? []
    : [
        {
          tag: 'adjust-volume',
          attrs: {
            amount: `${volume <= 0 ? -96 : round(20 * Math.log10(volume))}dB`,
          },
        },
      ]

const opacityOf = (opacity: number): Xml[] =>
  opacity === 1
    ? []
    : [{ tag: 'adjust-blend', attrs: { amount: round(opacity) } }]

const spineOf = (
  timeline: EngineTimeline,
  frames: (us: number) => number
): Spine[] => {
  const segments = timeline.segments
  const clips = segments.map((segment, index): Spine => {
    const previous = segments[index - 1]?.transition
    const fromUs = segment.startUs + (previous ? previous.durationUs / 2 : 0)
    const toUs = segments[index + 1]
      ? segments[index + 1]!.startUs + (segment.transition?.durationUs ?? 0) / 2
      : durationOf(segment) + segment.startUs
    const sourceUs = segment.inUs + (fromUs - segment.startUs) * segment.speed
    return {
      segment,
      fromUs,
      toUs,
      sourceUs,
      from: frames(fromUs),
      to: Math.max(frames(fromUs) + 1, frames(toUs)),
      source: frames(sourceUs),
    }
  })
  const last = clips.at(-1)
  if (!last || frames(timeline.durationUs) <= last.to) return clips
  return [
    ...clips,
    {
      segment: null,
      fromUs: last.toUs,
      toUs: timeline.durationUs,
      sourceUs: 0,
      from: last.to,
      to: frames(timeline.durationUs),
      source: 0,
    },
  ]
}

const durationOf = (segment: EngineSegment) =>
  Math.round((segment.outUs - segment.inUs) / segment.speed)

const endOf = (item: EngineOverlay | EngineAudio) =>
  item.startUs + audioClipDurationUs(item)

type AssetEntry = {
  id: string
  uri: string
  kind: 'video' | 'image' | 'audio'
  width: number
  height: number
  durationUs: number
}

const assetTable = (timeline: EngineTimeline) => {
  const byUri = new Map<string, AssetEntry>()
  const add = (
    item: {
      uri: string
      sourceDurationUs: number
      width?: number
      height?: number
    },
    kind: AssetEntry['kind']
  ) => {
    if (byUri.has(item.uri)) return
    byUri.set(item.uri, {
      id: `rAsset${byUri.size + 1}`,
      uri: item.uri,
      kind,
      width: item.width ?? 0,
      height: item.height ?? 0,
      durationUs: kind === 'image' ? 0 : item.sourceDurationUs,
    })
  }
  timeline.segments.forEach((segment) => add(segment, segment.kind))
  timeline.overlays.forEach((overlay) => add(overlay, overlay.kind))
  timeline.audio.forEach((clip) => add(clip, 'audio'))
  return { byUri, list: [...byUri.values()] }
}

const assetNode = (
  asset: AssetEntry,
  folder: string,
  options: FcpxmlOptions,
  duration: string
): Xml => ({
  tag: 'asset',
  attrs: {
    id: asset.id,
    name: stem(options.mediaName(asset.uri)),
    start: '0s',
    duration,
    hasVideo: asset.kind === 'audio' ? undefined : 1,
    hasAudio: asset.kind === 'image' ? undefined : 1,
    format: asset.kind === 'audio' ? undefined : 'rFormat',
    audioSources: asset.kind === 'image' ? undefined : 1,
    audioChannels: asset.kind === 'image' ? undefined : 2,
    audioRate: asset.kind === 'image' ? undefined : 48000,
    src: `${folder}/${encodeURIComponent(options.mediaName(asset.uri))}`,
  },
})

const titleNode = (
  text: EngineText,
  styleId: string,
  canvasHeight: number,
  placement: Record<string, string | number>
): Xml => ({
  tag: 'title',
  attrs: {
    ref: 'rTitle',
    name: `${text.text.split('\n')[0]?.slice(0, 40) ?? ''} - Basic Title`,
    ...placement,
  },
  children: [
    {
      tag: 'text',
      attrs: {},
      children: [
        { tag: 'text-style', attrs: { ref: styleId }, text: text.text },
      ],
    },
    {
      tag: 'text-style-def',
      attrs: { id: styleId },
      children: [
        {
          tag: 'text-style',
          attrs: {
            font: text.font === 'system' ? 'Helvetica' : text.font,
            fontSize: Math.round(text.size * canvasHeight),
            fontColor: `${colorOf(text.color)} 1`,
            alignment: text.align,
          },
        },
      ],
    },
  ],
})

const colorOf = (hex: string) =>
  [1, 3, 5]
    .map((at) => round(Number.parseInt(hex.slice(at, at + 2), 16) / 255))
    .join(' ')

const lanesOf = (items: readonly { startUs: number; endUs: number }[]) => {
  const ends: number[] = []
  return items.map((item) => {
    const free = ends.findIndex((end) => end <= item.startUs)
    const lane = free === -1 ? ends.length : free
    ends[lane] = item.endUs
    return lane + 1
  })
}

const stem = (name: string) => name.replace(/\.[^./\\]+$/, '')

const round = (value: number) => Math.round(value * 1000) / 1000

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

const escape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const serialize = (node: Xml, depth: number): string => {
  const pad = '  '.repeat(depth)
  const attrs = Object.entries(node.attrs)
    .filter(
      (entry): entry is [string, string | number] => entry[1] !== undefined
    )
    .map(([key, value]) => ` ${key}="${escape(String(value))}"`)
    .join('')
  if (node.text !== undefined)
    return `${pad}<${node.tag}${attrs}>${escape(node.text)}</${node.tag}>`
  if (!node.children || node.children.length === 0)
    return `${pad}<${node.tag}${attrs}/>`
  return `${pad}<${node.tag}${attrs}>\n${node.children.map((child) => serialize(child, depth + 1)).join('\n')}\n${pad}</${node.tag}>`
}
