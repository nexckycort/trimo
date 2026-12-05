import type { Project } from '@trimo/core'
import { useEffect, useEffectEvent, useRef } from 'react'
import { strings } from '@/i18n/strings'
import {
  createTimeline,
  type TimelineController,
  type TimelineHostEvent,
} from './create-timeline'
import type { TimelineMedia } from './media'
import type { TimelineOp } from './ops'
import type { PlayheadCell } from './playhead'
import type { TimelineSelection } from './scene'

type TimelineProps = {
  project: Project
  selection: TimelineSelection
  playhead: PlayheadCell
  media: TimelineMedia
  onSeek: (timeUs: number) => void
  onSelect: (selection: TimelineSelection) => void
  onCommit: (op: TimelineOp) => void
  onUndo: () => void
  onRedo: () => void
}

export function Timeline({
  project,
  selection,
  playhead,
  media,
  onSeek,
  onSelect,
  onCommit,
  onUndo,
  onRedo,
}: TimelineProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<TimelineController | null>(null)

  const handleEvent = useEffectEvent((event: TimelineHostEvent) => {
    if (event.type === 'seek') onSeek(event.timeUs)
    if (event.type === 'select') onSelect(event.selection)
    if (event.type === 'commit') onCommit(event.op)
    if (event.type === 'undo') onUndo()
    if (event.type === 'redo') onRedo()
  })
  const current = useEffectEvent(() => ({ project, selection }))

  useEffect(() => {
    const host = hostRef.current!
    const controller = createTimeline(host, {
      playhead,
      media,
      labels: strings.web.filterKinds,
      label: strings.web.timeline,
      onEvent: (event) => handleEvent(event),
    })
    const initial = current()
    controller.setProject(initial.project)
    controller.setSelection(initial.selection)
    controllerRef.current = controller
    return () => {
      controllerRef.current = null
      controller.dispose()
    }
  }, [playhead, media])

  useEffect(() => {
    controllerRef.current?.setProject(project)
  }, [project])

  useEffect(() => {
    controllerRef.current?.setSelection(selection)
  }, [selection])

  return <div ref={hostRef} className='relative size-full overflow-hidden' />
}
