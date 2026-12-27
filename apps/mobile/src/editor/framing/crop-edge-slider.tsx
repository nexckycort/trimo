import {
  type Crop,
  type CropEdge,
  MIN_CROP_SPAN,
  setClipCrop,
} from '@trimo/core'
import { formatPercent } from '@/components/ui/slider-math'
import { strings } from '@/i18n/strings'
import { ParamSlider } from '../rough-cut/param-slider'
import { useLiveEdit } from '../tools/use-live-edit'
import { setCropEdge } from './framing-math'

export function CropEdgeSlider({
  clipId,
  crop,
  edge,
  aspect,
}: {
  clipId: string
  crop: Crop
  edge: CropEdge
  aspect: number | null
}) {
  const label = strings.framing.cropEdges[edge]
  const liveEdit = useLiveEdit((project, value) =>
    setClipCrop(
      project,
      clipId,
      setCropEdge(
        project.clips.find((clip) => clip.id === clipId)?.crop ?? crop,
        edge,
        value,
        aspect
      )
    )
  )

  return (
    <ParamSlider
      label={label}
      format={formatPercent}
      value={crop[edge]}
      min={setCropEdge(crop, edge, 0, aspect)[edge]}
      max={setCropEdge(crop, edge, 1 - MIN_CROP_SPAN, aspect)[edge]}
      step={0.005}
      nudge={0.01}
      {...liveEdit}
    />
  )
}
