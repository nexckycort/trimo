import {
  type Asset,
  canReverse,
  clipAtTime,
  duplicateClip,
  insertFreezeFrame,
  projectDurationUs,
  replaceClipMedia,
  reverseClip,
  sourceTimeUs,
  unreverseClip,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { Alert } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { pickOneMedia } from '@/lib/media-import'
import { reportAndReturn } from '@/lib/nexo'
import type { Tool, ToolPressContext, ToolState } from '../tools/types'
import { reverseJobs, reverseMedia } from './reverse-store'
import { SpeedPanel } from './speed-panel'

const selectedClipOf = (state: ToolState) =>
  state.project.clips.find((clip) => clip.id === state.selection?.id)

const isVideoSelected = (state: ToolState) => {
  const clip = selectedClipOf(state)
  return (
    clip !== undefined && state.project.assets[clip.assetId]?.kind === 'video'
  )
}

export const timingTools: Tool[] = [
  {
    id: 'clip.speed',
    label: strings.timing.speed,
    symbol: {
      ios: 'gauge.with.dots.needle.67percent',
      android: 'speed',
      web: 'speed',
    },
    scope: 'clip',
    order: 150,
    isEnabled: isVideoSelected,
    panel: SpeedPanel,
  },
  {
    id: 'clip.reverse',
    label: strings.timing.reverse,
    symbol: {
      ios: 'arrow.uturn.backward',
      android: 'fast_rewind',
      web: 'fast_rewind',
    },
    scope: 'clip',
    order: 170,
    isEnabled: isVideoSelected,
    onPress: (context) => toggleReverse(context),
  },
  {
    id: 'clip.freeze',
    label: strings.timing.freeze,
    symbol: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
    scope: 'clip',
    order: 190,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: (context) => freezeFrame(context),
  },
  {
    id: 'clip.duplicate',
    label: strings.timing.duplicate,
    symbol: {
      ios: 'plus.square.on.square',
      android: 'content_copy',
      web: 'content_copy',
    },
    scope: 'clip',
    order: 210,
    onPress: (context) => {
      const id = context.selection?.id
      if (id)
        context.edit((current) => duplicateClip(current, id, randomUUID()))
    },
  },
  {
    id: 'clip.replace',
    label: strings.timing.replace,
    symbol: {
      ios: 'arrow.triangle.2.circlepath',
      android: 'swap_horiz',
      web: 'swap_horiz',
    },
    scope: 'clip',
    order: 230,
    onPress: async (context) => {
      const id = context.selection?.id
      if (!id) return
      await context.pause()
      const asset = await pickOneMedia()
      if (!asset) return
      if (replaceClipMedia(context.project, id, asset) === context.project) {
        deleteMediaFiles([asset])
        return
      }
      context.edit((current) => replaceClipMedia(current, id, asset))
    },
  },
]

const toggleReverse = async (context: ToolPressContext) => {
  const clip = selectedClipOf(context)
  const source = clip && context.project.assets[clip.assetId]
  if (!clip || !source || clip.id in reverseJobs.getState().progress) return
  if (clip.reversed) {
    context.edit((current) => unreverseClip(current, clip.id))
    return
  }
  if (!canReverse(context.project, clip)) {
    Alert.alert(strings.timing.reverseTooLong)
    return
  }
  const reversed = await reverseMedia(clip, source)
  if (!reversed) {
    Alert.alert(strings.timing.reverseFailed)
    return
  }
  context.edit((current) =>
    reverseClip(current, clip.id, reversed, {
      inUs: clip.inUs,
      outUs: clip.outUs,
    })
  )
}

const freezeFrame = async (context: ToolPressContext) => {
  await context.pause()
  const timeUs = context.playheadUs.get()
  const clip = clipAtTime(context.project, timeUs)
  const source = clip && context.project.assets[clip.assetId]
  if (!clip || !source) return
  const canvas = context.project.canvas
  const longSide = Math.max(canvas.width, canvas.height)
  const dir = new Directory(Paths.document, 'media')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const id = randomUUID()
  const offsetUs = Math.min(
    Math.max(timeUs - clip.startUs, 0),
    clip.endUs - clip.startUs - 1
  )
  const uri = await TrimoEngine.extractFrame(
    source.uri,
    sourceTimeUs(clip, offsetUs),
    longSide,
    new File(dir, `${id}.jpg`).uri
  ).catch(reportAndReturn('engine-freeze-frame', null))
  if (!uri) {
    Alert.alert(strings.timing.freezeFailed)
    return
  }
  const scale = Math.min(1, longSide / Math.max(source.width, source.height, 1))
  const still: Asset = {
    id,
    uri,
    kind: 'image',
    durationUs: 0,
    width: Math.round(source.width * scale),
    height: Math.round(source.height * scale),
  }
  context.edit((current) =>
    insertFreezeFrame(current, timeUs, still, {
      clipId: randomUUID(),
      splitId: randomUUID(),
    })
  )
}
