import type { LookTarget, Project } from '@trimo/core'
import {
  cancelPreview,
  commitPreview,
  currentSelection,
  edit,
  editorStore,
  liveProject,
  previewEdit,
  startPreview,
} from '../editor-store'
import { onPlayhead } from '../playback'
import { placementTargetAt } from '../preview/placement'
import { containedFrame, type Point } from '../preview/transform-math'
import { playheadUs, transport } from '../transport'
import {
  dragMask,
  handlePoint,
  hasHandle,
  type LiveMask,
  MASK_HANDLES,
  type MaskGrab,
  type MaskView,
  maskGrabAt,
  maskPath,
  maskView,
} from './mask-box-math'
import { maskingTarget } from './mask-store'
import { liveMask, maskOf, placeMask } from './placed-mask'

type Drag = {
  pointerId: number
  target: LookTarget
  grab: MaskGrab
  start: LiveMask
  view: MaskView
  origin: Point
  started: boolean
}

const DRAG_SLOP_PX = 2
const NUDGE_PX = 1
const BIG_NUDGE_PX = 10
const OUTSIDE_OPACITY = '0.4'

const CURSORS: Record<MaskGrab, string> = {
  move: 'move',
  width: 'ew-resize',
  height: 'ns-resize',
  feather: 'ns-resize',
  rotate: 'grab',
}

const ARROWS: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

export const mountMaskBox = (root: HTMLElement) => {
  const outlines = root.querySelectorAll('[data-outline]')
  const handles = MASK_HANDLES.flatMap((name) => {
    const element = root.querySelector<HTMLElement>(`[data-handle=${name}]`)
    return element ? [{ name, element }] : []
  })
  const view = {
    stage: { x: 0, y: 0, width: 0, height: 0 },
    drag: null as Drag | null,
    frameId: 0,
  }

  const maskIn = (project: Project) => {
    const target = maskingTarget()
    const mask = target && maskOf(project, target)
    const frame = containedFrame(project.canvas, view.stage)
    const timeUs = playheadUs()
    const item = placementTargetAt(
      project,
      currentSelection(editorStore.state),
      timeUs,
      frame
    )
    if (!mask || !item) return null
    const live = liveMask(mask)
    const placed = maskView(live, mask.shape, item.placement, item.base, frame)
    return {
      target,
      shape: mask.shape,
      live,
      view: { ...placed, x: placed.x + frame.x, y: placed.y + frame.y },
      inside: timeUs >= item.startUs && timeUs < item.endUs,
    }
  }

  const draw = () => {
    view.frameId = 0
    const current = maskIn(liveProject(editorStore.state))
    if (!current) return
    const path = maskPath(current.shape, current.view)
    for (const outline of outlines) outline.setAttribute('d', path)
    root.style.opacity = current.inside || view.drag ? '1' : OUTSIDE_OPACITY
    for (const { name, element } of handles) {
      element.hidden = !hasHandle(current.shape, name)
      const point = handlePoint(
        current.view,
        name,
        current.live.feather,
        view.stage
      )
      element.style.transform = `translate(${point.x}px, ${point.y}px) rotate(${current.view.radians}rad)`
    }
  }

  const schedule = () => {
    if (!view.frameId) view.frameId = requestAnimationFrame(draw)
  }

  const pointOf = (event: PointerEvent) => {
    const bounds = root.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  const grabAt = (
    point: Point,
    current: NonNullable<ReturnType<typeof maskIn>>
  ) =>
    maskGrabAt(
      point,
      current.view,
      current.shape,
      current.live.feather,
      view.stage
    )

  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || view.drag) return
    const current = maskIn(editorStore.state.history.present)
    if (!current) return
    const origin = pointOf(event)
    event.preventDefault()
    root.focus()
    root.setPointerCapture(event.pointerId)
    transport.pause()
    view.drag = {
      pointerId: event.pointerId,
      target: current.target,
      grab: grabAt(origin, current),
      start: current.live,
      view: current.view,
      origin,
      started: false,
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    const drag = view.drag
    const point = pointOf(event)
    if (!drag || drag.pointerId !== event.pointerId) {
      const current = maskIn(editorStore.state.history.present)
      root.style.cursor = current ? CURSORS[grabAt(point, current)] : ''
      return
    }
    const delta = { x: point.x - drag.origin.x, y: point.y - drag.origin.y }
    if (!drag.started) {
      if (Math.hypot(delta.x, delta.y) < DRAG_SLOP_PX) return
      drag.started = true
      startPreview()
    }
    const placed = dragMask(
      drag.start,
      drag.view,
      drag.grab,
      drag.origin,
      delta
    )
    previewEdit((project) => placeMask(project, drag.target, placed))
  }

  const end = (commit: boolean) => {
    if (view.drag?.started) {
      if (commit) commitPreview()
      else cancelPreview()
    }
    view.drag = null
  }

  const onPointerUp = (event: PointerEvent) => {
    if (view.drag?.pointerId === event.pointerId) end(true)
  }

  const onPointerCancel = (event: PointerEvent) => {
    if (view.drag?.pointerId === event.pointerId) end(false)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && view.drag) {
      event.preventDefault()
      event.stopPropagation()
      end(false)
      return
    }
    const arrow = ARROWS[event.key]
    if (!arrow || view.drag || event.altKey || event.ctrlKey || event.metaKey)
      return
    const current = maskIn(editorStore.state.history.present)
    if (!current) return
    event.preventDefault()
    const step = event.shiftKey ? BIG_NUDGE_PX : NUDGE_PX
    const placed = dragMask(current.live, current.view, 'move', current.view, {
      x: arrow.x * step,
      y: arrow.y * step,
    })
    edit((project) => placeMask(project, current.target, placed))
  }

  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    view.stage = {
      x: 0,
      y: 0,
      width: entry.contentRect.width,
      height: entry.contentRect.height,
    }
    schedule()
  })
  observer.observe(root)
  root.addEventListener('pointerdown', onPointerDown)
  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('pointerup', onPointerUp)
  root.addEventListener('pointercancel', onPointerCancel)
  root.addEventListener('lostpointercapture', onPointerCancel)
  root.addEventListener('keydown', onKeyDown)
  const subscription = editorStore.subscribe(schedule)
  const stopWatching = onPlayhead(schedule)

  return () => {
    subscription.unsubscribe()
    stopWatching()
    cancelAnimationFrame(view.frameId)
    observer.disconnect()
    root.removeEventListener('pointerdown', onPointerDown)
    root.removeEventListener('pointermove', onPointerMove)
    root.removeEventListener('pointerup', onPointerUp)
    root.removeEventListener('pointercancel', onPointerCancel)
    root.removeEventListener('lostpointercapture', onPointerCancel)
    root.removeEventListener('keydown', onKeyDown)
    end(false)
  }
}
