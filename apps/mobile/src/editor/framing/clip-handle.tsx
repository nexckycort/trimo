import {
  clipDurationUs,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  setClipTransformAt,
} from '@trimo/core'
import type { SharedValue } from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { useMasking } from '../look/mask-store'
import { transformAt } from '../timeline/keyframes'
import { TransformBox, TransformBoxOutline } from '../transform-box'
import { useCroppingClipId } from './crop-store'
import { fitBox } from './framing-math'
import { usePlacedClip } from './use-placed-clip'

export function ClipHandle({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const placed = usePlacedClip()
  const edit = useEditor((state) => state.edit)
  const cropping = useCroppingClipId() !== null
  const masking = useMasking()
  if (!placed || cropping || masking) return null
  const { clip, source } = placed
  return (
    <TransformBox
      key={clip.id}
      placementAt={(timeUs) => {
        'worklet'
        return transformAt(clip, timeUs)
      }}
      committed={clip.transform}
      baseSize={(frame) => {
        'worklet'
        return fitBox(source, clip.crop, frame)
      }}
      startUs={clip.startUs}
      endUs={clip.startUs + clipDurationUs(clip)}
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
