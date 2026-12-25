import {
  type Asset,
  clipDurationUs,
  type LookTarget,
  type Mask,
  type Overlay,
  overlayEndUs,
} from '@trimo/core'
import type { SharedValue } from 'react-native-reanimated'
import { useEditor } from '../editor-store'
import { fitBox } from '../framing/framing-math'
import { usePlacedClip } from '../framing/use-placed-clip'
import { transformAt } from '../timeline/keyframes'
import { useSelectedOverlay } from '../tools/tool-context'
import { MaskBox } from './mask-box'
import { useMasking } from './mask-store'

export function MaskHandle({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const masking = useMasking()
  const overlay = useSelectedOverlay()
  const asset = useEditor((state) =>
    overlay ? state.history.present.assets[overlay.assetId] : undefined
  )
  if (!masking) return null
  if (!overlay) return <ClipMaskBox playheadUs={playheadUs} />
  return overlay.mask && asset ? (
    <OverlayMaskBox
      overlay={overlay}
      mask={overlay.mask}
      asset={asset}
      playheadUs={playheadUs}
    />
  ) : null
}

function ClipMaskBox({ playheadUs }: { playheadUs: SharedValue<number> }) {
  const placed = usePlacedClip()
  if (!placed?.clip.mask) return null
  const { clip, source } = placed
  const target: LookTarget = { kind: 'clip', id: clip.id }
  return (
    <MaskBox
      key={clip.id}
      target={target}
      mask={placed.clip.mask}
      placementAt={(timeUs) => {
        'worklet'
        return transformAt(clip, timeUs)
      }}
      baseSize={(frame) => {
        'worklet'
        return fitBox(source, clip.crop, frame)
      }}
      startUs={clip.startUs}
      endUs={clip.startUs + clipDurationUs(clip)}
      playheadUs={playheadUs}
    />
  )
}

function OverlayMaskBox({
  overlay,
  mask,
  asset,
  playheadUs,
}: {
  overlay: Overlay
  mask: Mask
  asset: Asset
  playheadUs: SharedValue<number>
}) {
  const target: LookTarget = { kind: 'overlay', id: overlay.id }
  const aspect = asset.width > 0 ? asset.height / asset.width : 1
  return (
    <MaskBox
      key={overlay.id}
      target={target}
      mask={mask}
      placementAt={(timeUs) => {
        'worklet'
        return transformAt(overlay, timeUs)
      }}
      baseSize={(frame) => {
        'worklet'
        return { width: frame.width, height: frame.width * aspect }
      }}
      startUs={overlay.startUs}
      endUs={overlayEndUs(overlay)}
      playheadUs={playheadUs}
    />
  )
}
