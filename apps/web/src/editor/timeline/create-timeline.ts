import type { Project } from '@trimo/core'
import { currentPalette } from '@/theme/current-palette'
import { keyAction } from './keys'
import type { TimelineMedia } from './media'
import type { TimelineOp } from './ops'
import type { PlayheadCell } from './playhead'
import type {
  PointerPhase,
  TimelineCommand,
  TimelineEvent,
  ViewState,
} from './protocol'
import type { FilterLabels, TimelineSelection } from './scene'

export type TimelineHostEvent =
  | { type: 'seek'; timeUs: number }
  | { type: 'select'; selection: TimelineSelection }
  | { type: 'commit'; op: TimelineOp }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'gesture'; active: boolean }
  | { type: 'view'; view: ViewState }

export type TimelineController = ReturnType<typeof createTimeline>

const LINE_PX = 16

export const createTimeline = (
  host: HTMLElement,
  options: {
    playhead: PlayheadCell
    media: TimelineMedia
    view: ViewState | null
    labels: FilterLabels
    label: string
    onEvent: (event: TimelineHostEvent) => void
  }
) => {
  const canvas = document.createElement('canvas')
  canvas.className = 'block size-full touch-none outline-none'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', options.label)
  host.append(canvas)
  const surface = canvas.transferControlToOffscreen()
  const media = options.media.connect()
  const worker = new Worker(new URL('./timeline.worker.ts', import.meta.url), {
    type: 'module',
  })
  const sent = {
    project: null as Project | null,
    pointerId: null as number | null,
  }
  const send = (command: TimelineCommand, transfer: Transferable[] = []) =>
    worker.postMessage(command, transfer)
  const size = () => ({
    width: host.clientWidth,
    height: host.clientHeight,
    dpr: devicePixelRatio,
  })

  send(
    {
      type: 'init',
      canvas: surface,
      playhead: options.playhead,
      media: media.port,
      view: options.view,
      size: size(),
      palette: currentPalette(),
      labels: options.labels,
    },
    [surface, media.port]
  )

  const resizing = new ResizeObserver(() =>
    send({ type: 'resize', size: size() })
  )
  resizing.observe(canvas, { box: 'device-pixel-content-box' })
  const theming = new MutationObserver(() =>
    send({ type: 'palette', palette: currentPalette() })
  )
  theming.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })

  const forward = (phase: PointerPhase) => (event: PointerEvent) => {
    if (sent.pointerId !== null && event.pointerId !== sent.pointerId) return
    if (phase === 'up' || phase === 'cancel') sent.pointerId = null
    send({ type: 'pointer', phase, x: event.offsetX, y: event.offsetY })
  }
  const forwardMove = forward('move')
  const forwardUp = forward('up')
  const forwardCancel = forward('cancel')
  const forwardLeave = forward('leave')
  const forwardDown = forward('down')
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || sent.pointerId !== null) return
    canvas.setPointerCapture(event.pointerId)
    canvas.focus()
    forwardDown(event)
    sent.pointerId = event.pointerId
  }
  const onWheel = (event: WheelEvent) => {
    event.preventDefault()
    const scale =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? LINE_PX
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? host.clientWidth
          : 1
    send({
      type: 'wheel',
      x: event.offsetX,
      dx: event.deltaX * scale,
      dy: event.deltaY * scale,
      zoom: event.ctrlKey || event.metaKey,
      horizontal: event.shiftKey,
    })
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const action = keyAction(event)
    if (!action) return
    event.preventDefault()
    if (action === 'undo' || action === 'redo')
      options.onEvent({ type: action })
    else send({ type: 'key', action })
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', forwardMove)
  canvas.addEventListener('pointerup', forwardUp)
  canvas.addEventListener('pointercancel', forwardCancel)
  canvas.addEventListener('pointerleave', forwardLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('keydown', onKeyDown)

  worker.addEventListener('message', (event: MessageEvent<TimelineEvent>) => {
    const message = event.data
    if (message.type === 'cursor') canvas.style.cursor = message.cursor
    if (message.type === 'commit') sent.project = null
    if (message.type !== 'cursor') options.onEvent(message)
  })

  return {
    setProject: (project: Project) => {
      if (project === sent.project) return
      sent.project = project
      send({ type: 'project', project })
    },
    setSelection: (selection: TimelineSelection) =>
      send({ type: 'selection', selection }),
    follow: (clock: PlayheadCell | null) => send({ type: 'follow', clock }),
    seek: (timeUs: number) => send({ type: 'seek', timeUs }),
    dispose: () => {
      resizing.disconnect()
      theming.disconnect()
      worker.terminate()
      media.close()
      canvas.remove()
    },
  }
}
