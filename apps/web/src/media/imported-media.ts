import {
  addAudioClip,
  type Asset,
  insertClips,
  MIN_CLIP_US,
  type Project,
} from '@trimo/core'

export type MediaProbe =
  | {
      kind: 'video'
      durationUs: number
      width: number
      height: number
      rotation: number
      codec: string | null
      canDecode: boolean
      hasAudio: boolean
    }
  | { kind: 'image'; width: number; height: number }
  | {
      kind: 'audio'
      durationUs: number
      codec: string | null
      canDecode: boolean
    }

export const MEDIA_ACCEPT = 'video/*,image/*,audio/*'

export const toAsset = (
  probe: MediaProbe | null,
  id: string,
  uri: string
): Asset | null => {
  if (!probe) return null
  if (probe.kind === 'image')
    return probe.width > 0 && probe.height > 0
      ? {
          id,
          uri,
          kind: 'image',
          durationUs: 0,
          width: probe.width,
          height: probe.height,
        }
      : null
  if (!probe.canDecode || probe.durationUs < MIN_CLIP_US) return null
  const durationUs = Math.round(probe.durationUs)
  return probe.kind === 'video'
    ? {
        id,
        uri,
        kind: 'video',
        durationUs,
        width: probe.width,
        height: probe.height,
      }
    : { id, uri, kind: 'audio', durationUs, width: 0, height: 0 }
}

export const addImported = (
  project: Project,
  assets: readonly Asset[],
  newId: () => string,
  atUs = Number.MAX_SAFE_INTEGER
) => {
  const withVisuals = insertClips(
    project,
    assets
      .filter((asset) => asset.kind !== 'audio')
      .map((asset) => ({ clipId: newId(), asset })),
    atUs
  )
  return assets
    .filter((asset) => asset.kind === 'audio')
    .reduce(
      (placed, asset) => ({
        startUs: placed.startUs + asset.durationUs,
        project: addAudioClip(placed.project, asset, newId(), placed.startUs),
      }),
      { startUs: 0, project: withVisuals }
    ).project
}

export const mediaPath = (id: string, file: { name: string; type: string }) =>
  `media/${id}${extensionOf(file)}`

const extensionOf = (file: { name: string; type: string }) => {
  const match = /\.[A-Za-z0-9]{1,8}$/.exec(file.name)
  if (match) return match[0].toLowerCase()
  const subtype = /^(?:video|image|audio)\/([a-z0-9]{1,8})$/.exec(file.type)
  return subtype ? `.${subtype[1]}` : ''
}
