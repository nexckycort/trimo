import {
  clipDurationUs,
  layoutClips,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  setClipTransformAt,
} from '@trimo/core'
import type { SharedValue } from 'react-native-reanimated'
import { useShallow } from 'zustand/react/shallow'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { transformAt } from '../timeline/keyframes'
import { useSelectedClip } from '../tools/tool-context'
import { TransformBox, TransformBoxOutline } from '../transform-box'
import { useCroppingClipId } from './crop-store'
import { fitBox } from './framing-math'

export function ClipHandle({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const clip = useSelectedClip()
  const startUs = useEditor(
    (state) =>
      layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === state.selectedClipId
      )?.startUs ?? 0
  )
  const source = useEditor(
    useShallow((state) => {
      const asset = clip && state.history.present.assets[clip.assetId]
      return { width: asset?.width ?? 0, height: asset?.height ?? 0 }
    })
  )
  const edit = useEditor((state) => state.edit)
  const cropping = useCroppingClipId() !== null
  if (!clip || cropping || source.width === 0 || source.height === 0)
    return null
  const placed = { ...clip, startUs }
  return (
    <TransformBox
      key={clip.id}
      placementAt={(timeUs) => {
        'worklet'
        return transformAt(placed, timeUs)
      }}
      committed={clip.transform}
      baseSize={(frame) => {
        'worklet'
        return fitBox(source, clip.crop, frame)
      }}
      startUs={startUs}
      endUs={startUs + clipDurationUs(clip)}
      minScale={MIN_OVERLAY_SCALE}
      maxScale={MAX_OVERLAY_SCALE}
      playheadUs={playheadUs}
      accessibilityLabel={strings.framing.move}
      onPlace={(placement) => {
        const timeUs = playheadUs.get()
        edit((current) =>
          setClipTransformAt(current, clip.id, timeUs, placement)
        )
      }}
    >
      <TransformBoxOutline />
    </TransformBox>
  )
}
