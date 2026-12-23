import type { EngineTimeline } from '@trimo/core'
import { isStoredLut, lutUrisOf } from './look/sources.ts'
import type { MediaRef, PreviewSources } from './protocol.ts'
import { fontUrisOf, isStoredFont } from './text/stored.ts'

export const resolveSources = (
  timeline: EngineTimeline,
  sources: PreviewSources,
  baseUri: string
) => {
  const absolute = (media: MediaRef) =>
    typeof media === 'string' ? new URL(media, baseUri).href : media
  const pick = (uri: string, role: 'original' | 'proxy') => {
    const source = sources[uri] ?? uri
    if (typeof source === 'string' || source instanceof Blob)
      return absolute(source)
    return absolute(
      role === 'proxy' ? (source.proxy ?? source.original) : source.original
    )
  }
  const audioUris = [
    ...timeline.segments,
    ...timeline.audio,
    ...timeline.overlays,
  ].map((clip) => clip.uri)
  return {
    video: Object.fromEntries<MediaRef>([
      ...[...timeline.segments, ...timeline.overlays].map(
        (clip) => [clip.uri, pick(clip.uri, 'proxy')] as const
      ),
      ...timeline.overlays.flatMap((overlay) =>
        overlay.cutout
          ? [
              [
                overlay.cutout.uri,
                pick(overlay.cutout.uri, 'original'),
              ] as const,
            ]
          : []
      ),
      ...[...lutUrisOf(timeline), ...fontUrisOf(timeline)].map(
        (uri) =>
          [
            uri,
            sources[uri] === undefined &&
            (isStoredLut(uri) || isStoredFont(uri))
              ? uri
              : pick(uri, 'original'),
          ] as const
      ),
    ]),
    audio: Object.fromEntries(
      audioUris.map((uri) => [uri, pick(uri, 'original')])
    ),
  }
}
