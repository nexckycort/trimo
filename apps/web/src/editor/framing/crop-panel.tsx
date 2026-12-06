import { type Crop, NO_CROP, setClipCrop } from '@trimo/core'
import { useEffect } from 'react'
import RestartAltIcon from '~icons/material-symbols/restart-alt'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { playheadUs, seekPlayback } from '../playback'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { selectedClipEndUs, selectedClipStartUs } from '../tools/selected'
import {
  useLiveSelectedClip,
  useLiveToolState,
  useToolState,
} from '../tools/tool-hooks'
import { setCropRatio, useCropRatio } from './crop-store'
import { CROP_RATIOS, cropAspect, dragCrop, lockCrop } from './framing-math'

export function CropPanel() {
  const clip = useLiveSelectedClip()
  const ratio = useCropRatio(clip?.id)
  const width = useLiveToolState((state) =>
    clip ? (state.project.assets[clip.assetId]?.width ?? 0) : 0
  )
  const height = useLiveToolState((state) =>
    clip ? (state.project.assets[clip.assetId]?.height ?? 0) : 0
  )
  const startUs = useToolState(selectedClipStartUs)
  const endUs = useToolState(selectedClipEndUs)
  useEffect(() => {
    const timeUs = playheadUs()
    if (endUs > startUs && (timeUs < startUs || timeUs >= endUs))
      seekPlayback(startUs)
  }, [startUs, endUs])
  if (!clip) return null
  const aspect = cropAspect(ratio, { width, height })
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.framing.ratios}
        value={ratio}
        onValueChange={(value) => {
          const next = CROP_RATIOS.find((candidate) => candidate === value)
          if (!next) return
          setCropRatio(clip.id, next)
          const locked = lockCrop(
            clip.crop,
            cropAspect(next, { width, height })
          )
          edit((project) => setClipCrop(project, clip.id, locked))
        }}
        className='w-full'
      >
        {CROP_RATIOS.map((option) => (
          <ToggleGroupItem key={option} value={option}>
            {option === 'free' ? strings.framing.free : option}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {EDGES.map((edge) => (
        <div key={edge} className='flex flex-col gap-1.5'>
          <span className='text-xs font-medium text-muted-foreground'>
            {strings.webVisual.cropEdges[edge]}
          </span>
          <LiveSlider
            label={strings.webVisual.cropEdges[edge]}
            value={clip.crop[edge]}
            min={0}
            max={0.9}
            step={0.005}
            format={formatPercent}
            change={(project, value) => {
              const crop =
                project.clips.find((candidate) => candidate.id === clip.id)
                  ?.crop ?? clip.crop
              const delta = (value - crop[edge]) * EDGE_SIGN[edge]
              const horizontal = edge === 'left' || edge === 'right'
              return setClipCrop(
                project,
                clip.id,
                dragCrop(
                  crop,
                  edge,
                  horizontal ? delta : 0,
                  horizontal ? 0 : delta,
                  aspect
                )
              )
            }}
          />
        </div>
      ))}
      <Button
        variant='outline'
        size='sm'
        className='self-start'
        disabled={isUncropped(clip.crop)}
        onClick={() => {
          setCropRatio(clip.id, 'free')
          edit((project) => setClipCrop(project, clip.id, NO_CROP))
        }}
      >
        <RestartAltIcon />
        {strings.framing.reset}
      </Button>
    </div>
  )
}

const EDGES = ['left', 'right', 'top', 'bottom'] as const

const EDGE_SIGN = { left: 1, right: -1, top: 1, bottom: -1 }

const isUncropped = (crop: Crop) =>
  crop.left === 0 && crop.top === 0 && crop.right === 0 && crop.bottom === 0
