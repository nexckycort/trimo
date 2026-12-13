import type { Project } from '@trimo/core'
import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react'
import { strings } from '@/i18n/strings'
import {
  createTimeline,
  type TimelineController,
  type TimelineHostEvent,
} from './create-timeline'
import type { TimelineMedia } from './media'
import { RULER_HEIGHT } from './metrics'
import type { TimelineOp } from './ops'
import type { PlayheadCell } from './playhead'
import type { ViewState } from './protocol'
import type { TimelineSelection } from './scene'

type TimelineProps = {
  project: Project
  selection: TimelineSelection
  agentTouchedIds: readonly string[]
  playhead: PlayheadCell
  media: TimelineMedia
  initialView?: ViewState | null
  headers?: ReactNode
  onAttach?: (controller: TimelineController) => () => void
  onSeek: (timeUs: number) => void
  onSelect: (selection: TimelineSelection) => void
  onCommit: (op: TimelineOp) => void
  onUndo: () => void
  onRedo: () => void
  onGesture?: (active: boolean) => void
  onView?: (view: ViewState) => void
  onDropAsset?: (timeUs: number, assetId: string) => void
}

export function Timeline({
  project,
  selection,
  agentTouchedIds,
  playhead,
  media,
  initialView = null,
  headers,
  onAttach,
  onSeek,
  onSelect,
  onCommit,
  onUndo,
  onRedo,
  onGesture,
  onView,
  onDropAsset,
}: TimelineProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const scrollbarRef = useRef<HTMLDivElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<TimelineController | null>(null)

  const handleEvent = useEffectEvent((event: TimelineHostEvent) => {
    if (event.type === 'seek') onSeek(event.timeUs)
    if (event.type === 'select') onSelect(event.selection)
    if (event.type === 'commit') onCommit(event.op)
    if (event.type === 'undo') onUndo()
    if (event.type === 'redo') onRedo()
    if (event.type === 'gesture') onGesture?.(event.active)
    if (event.type === 'view') onView?.(event.view)
    if (event.type === 'drop') onDropAsset?.(event.timeUs, event.assetId)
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
      scrollbar: scrollbarRef.current!,
      rows: rowsRef.current,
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

  useEffect(() => {
    controllerRef.current?.setAgentTouched(agentTouchedIds)
  }, [agentTouchedIds])

  return (
    <div className='flex size-full'>
      {headers && (
        <div className='relative w-12 shrink-0 border-r'>
          <div
            className='absolute inset-x-0 bottom-0 overflow-hidden'
            style={{ top: RULER_HEIGHT }}
          >
            <div
              ref={rowsRef}
              className='relative'
              style={{ top: -RULER_HEIGHT }}
            >
              {headers}
            </div>
          </div>
        </div>
      )}
      <div className='flex min-w-0 flex-1 flex-col'>
        <div
          ref={hostRef}
          className='relative min-h-0 flex-1 overflow-hidden'
        />
        <div
          ref={scrollbarRef}
          aria-hidden
          data-slot='timeline-scrollbar'
          className='relative mx-1 mb-1 h-2.5 shrink-0 touch-none rounded-full transition-colors hover:bg-muted'
        />
      </div>
    </div>
  )
}
