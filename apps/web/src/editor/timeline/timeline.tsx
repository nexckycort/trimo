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
import type { ViewState } from './protocol'
import type { TimelineSelection } from './scene'

type TimelineProps = {
  project: Project
  selection: TimelineSelection
  playhead: PlayheadCell
  media: TimelineMedia
  initialView?: ViewState | null
  onAttach?: (controller: TimelineController) => () => void
  onSeek: (timeUs: number) => void
  onSelect: (selection: TimelineSelection) => void
  onCommit: (op: TimelineOp) => void
  onUndo: () => void
  onRedo: () => void
  onGesture?: (active: boolean) => void
  onView?: (view: ViewState) => void
}

export function Timeline({
  project,
  selection,
  playhead,
  media,
  initialView = null,
  onAttach,
  onSeek,
  onSelect,
  onCommit,
  onUndo,
  onRedo,
  onGesture,
  onView,
}: TimelineProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<TimelineController | null>(null)

  const handleEvent = useEffectEvent((event: TimelineHostEvent) => {
    if (event.type === 'seek') onSeek(event.timeUs)
    if (event.type === 'select') onSelect(event.selection)
    if (event.type === 'commit') onCommit(event.op)
    if (event.type === 'undo') onUndo()
    if (event.type === 'redo') onRedo()
    if (event.type === 'gesture') onGesture?.(event.active)
    if (event.type === 'view') onView?.(event.view)
  })
  const current = useEffectEvent(() => ({ project, selection, initialView }))
  const attach = useEffectEvent(
    (controller: TimelineController) => onAttach?.(controller) ?? (() => {})
  )

  useEffect(() => {
    const host = hostRef.current!
    const initial = current()
    const controller = createTimeline(host, {
      playhead,
      media,
      view: initial.initialView,
      labels: strings.web.filterKinds,
      label: strings.web.timeline,
      onEvent: (event) => handleEvent(event),
    })
    controller.setProject(initial.project)
    controller.setSelection(initial.selection)
    controllerRef.current = controller
    const detach = attach(controller)
    return () => {
      detach()
      controllerRef.current = null
      controller.dispose()
      handleEvent({ type: 'gesture', active: false })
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
