import type { Project } from '@trimo/core'
import { currentPalette } from '@/theme/current-palette'
import { keyAction, type KeyAction } from './keys'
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
import { createScrollbar } from './scrollbar'

export type TimelineHostEvent =
  | { type: 'seek'; timeUs: number }
  | { type: 'select'; selection: TimelineSelection }
  | { type: 'commit'; op: TimelineOp }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'gesture'; active: boolean }
  | { type: 'view'; view: ViewState }
  | { type: 'drop'; timeUs: number; assetId: string }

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
    scrollbar: HTMLElement
    rows: HTMLElement | null
    onEvent: (event: TimelineHostEvent) => void
  }
) => {
  const canvas = document.createElement('canvas')
  canvas.className = 'block size-full touch-none outline-none'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', options.label)
  const overlay = document.createElement('canvas')
  overlay.className = 'pointer-events-none absolute inset-0 block size-full'
  overlay.setAttribute('aria-hidden', 'true')
  const playheadLine = document.createElement('div')
  playheadLine.className =
    'pointer-events-none absolute top-0 left-0 h-full will-change-transform'
  playheadLine.hidden = true
  playheadLine.setAttribute('aria-hidden', 'true')
  playheadLine.innerHTML =
    '<div class="absolute top-0 -left-px h-full w-0.5 bg-playhead"></div><div class="absolute top-0 -left-1.5 size-3 bg-playhead [clip-path:polygon(0_0,100%_0,100%_50%,50%_100%,0_50%)]"></div>'
  host.append(canvas, overlay, playheadLine)
  const surface = canvas.transferControlToOffscreen()
  const overlaySurface = overlay.transferControlToOffscreen()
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
      overlay: overlaySurface,
      playhead: options.playhead,
      media: media.port,
      view: options.view,
      size: size(),
      palette: currentPalette(),
      labels: options.labels,
    },
    [surface, overlaySurface, media.port]
  )

  const scrollbar = createScrollbar(options.scrollbar, (start, held) =>
    send({ type: 'scrollTo', start, held })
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
    send({
      type: 'pointer',
      phase,
      x: event.offsetX,
      y: event.offsetY,
      additive: event.shiftKey || event.ctrlKey || event.metaKey,
    })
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
    runKey(action)
  }
  const runKey = (action: KeyAction) => {
    if (action === 'undo' || action === 'redo')
      options.onEvent({ type: action })
    else send({ type: 'key', action })
  }
  const ASSET_DROP = 'application/trimo-asset'
  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes(ASSET_DROP)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
  const onDrop = (event: DragEvent) => {
    const assetId = event.dataTransfer?.getData(ASSET_DROP)
    if (!assetId) return
    event.preventDefault()
    send({ type: 'dropAt', x: event.offsetX, y: event.offsetY, assetId })
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', forwardMove)
  canvas.addEventListener('pointerup', forwardUp)
  canvas.addEventListener('pointercancel', forwardCancel)
  canvas.addEventListener('pointerleave', forwardLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('dragover', onDragOver)
  canvas.addEventListener('drop', onDrop)

  worker.addEventListener('message', (event: MessageEvent<TimelineEvent>) => {
    const message = event.data
    if (message.type === 'cursor') canvas.style.cursor = message.cursor
    if (message.type === 'playhead') {
      playheadLine.hidden = message.x === null
      if (message.x !== null)
        playheadLine.style.transform = `translateX(${message.x}px)`
    }
    if (message.type === 'scroll') {
      scrollbar.show(message.thumb)
      if (options.rows)
        options.rows.style.transform = `translateY(${-message.y}px)`
      return
    }
    if (message.type === 'commit') sent.project = null
    if (message.type !== 'cursor' && message.type !== 'playhead')
      options.onEvent(message)
  })

  return {
    setProject: (project: Project) => {
      if (project === sent.project) return
      sent.project = project
      send({ type: 'project', project })
    },
    setSelection: (selection: TimelineSelection) =>
      send({ type: 'selection', selection }),
    setAgentTouched: (ids: readonly string[]) =>
      send({ type: 'agentTouched', ids }),
    follow: (clock: PlayheadCell | null) => send({ type: 'follow', clock }),
    seek: (timeUs: number) => send({ type: 'seek', timeUs }),
    key: runKey,
    dispose: () => {
      resizing.disconnect()
      theming.disconnect()
      scrollbar.dispose()
      worker.terminate()
      media.close()
      canvas.remove()
      overlay.remove()
      playheadLine.remove()
    },
  }
}
