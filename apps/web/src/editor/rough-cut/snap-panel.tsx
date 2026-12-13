import {
  DEFAULT_CUT_SNAP_TOLERANCE_US,
  planCutSnaps,
  snapCutsToBeats,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import { ParamSlider } from './param-slider'

export function SnapPanel() {
  const project = useToolState((state) => state.project)
  const [toleranceUs, setToleranceUs] = useState(DEFAULT_CUT_SNAP_TOLERANCE_US)
  const count =
    project.markers.length === 0 ? 0 : planCutSnaps(project, toleranceUs).length
  const message =
    project.markers.length === 0
      ? strings.roughCut.noBeats
      : count === 0
        ? strings.roughCut.noCuts
        : strings.roughCut.moves(count)
  return (
    <div className='flex flex-col gap-4'>
      <ParamSlider
        label={strings.roughCut.reach}
        value={toleranceUs}
        min={50_000}
        max={500_000}
        step={10_000}
        format={(us) => `${(us / 1e6).toFixed(2)} s`}
        onChange={setToleranceUs}
      />
      <p role='status' className='text-sm text-muted-foreground'>
        {message}
      </p>
      <Button
        disabled={count === 0}
        onClick={() => {
          edit((current) => snapCutsToBeats(current, toleranceUs))
          toast(message)
        }}
      >
        {strings.roughCut.snapAction}
      </Button>
    </div>
  )
}
