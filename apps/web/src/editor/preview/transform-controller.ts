import type { Project } from '@trimo/core'
import { rememberCaptionPlacement } from '../captions/captions-store'
import {
  cancelPreview,
  commitPreview,
  currentSelection,
  edit,
  editorStore,
  liveProject,
  previewEdit,
  select,
  startPreview,
} from '../editor-store'
import { croppingClipId } from '../framing/crop-store'
import { maskingTarget } from '../look/mask-store'
import { onPlayhead } from '../playback'
import type { Selection } from '../selection'
import { toolStore } from '../tools/tool-store'
import { playheadUs, transport } from '../transport'
import {
  applyPlacement,
  type PlacementTarget,
  placementTargetAt,
} from './placement'
import { previewHitAt, previewTargets } from './preview-hit'
import {
  containedFrame,
  contains,
  cornerDragged,
  type Guides,
  grabsCorner,
  moved,
  NO_GUIDES,
  outsideSafeArea,
  type PlacedBox,
  type Placement,
  placedBox,
  type Point,
  type Size,
} from './transform-math'

type Elements = {
  root: HTMLElement
  frame: HTMLElement
  box: HTMLElement
  member: HTMLElement
  guideX: HTMLElement
  guideY: HTMLElement
  safeArea: HTMLElement
}

type Drag = {
  pointerId: number
  mode: 'move' | 'corner'
  selection: Selection
  grabbed: Placement
  limits: { minScale: number; maxScale: number }
  origin: Point
  grab: Point
  timeUs: number
  frame: ReturnType<typeof containedFrame>
  started: boolean
}

const DRAG_SLOP_PX = 3
const NUDGE_PX = 1
const BIG_NUDGE_PX = 10
const OUTSIDE_OPACITY = '0.4'

const ARROWS: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

const placeBox = (element: HTMLElement, box: PlacedBox) =>
  Object.assign(element.style, {
    width: `${box.size.width}px`,
    height: `${box.size.height}px`,
    transform: `translate(${box.center.x - box.size.width / 2}px, ${box.center.y - box.size.height / 2}px) rotate(${box.rotation}deg)`,
  })

export const mountTransformBox = (elements: Elements) => {
  const view = {
    container: { x: 0, y: 0, width: 0, height: 0 },
    drag: null as Drag | null,
    frameId: 0,
    drawn: {
      project: null as Project | null,
      selection: undefined as Selection | null | undefined,
      covered: false,
      timeUs: -1,
      width: -1,
      height: -1,
      target: null as PlacementTarget | null,
      inside: false,
    },
  }

  const frameOf = (project: { canvas: Size }) => {
    const frame = containedFrame(project.canvas, view.container)
    return {
      ...frame,
      x: frame.x + view.container.x,
      y: frame.y + view.container.y,
    }
  }

  const pointIn = (event: PointerEvent, frame: { x: number; y: number }) => {
    const rect = elements.root.getBoundingClientRect()
    return {
      x: event.clientX - rect.left - frame.x,
      y: event.clientY - rect.top - frame.y,
    }
  }

  const draw = () => {
    view.frameId = 0
    const state = editorStore.state
    const project = liveProject(state)
    const selection = currentSelection(state)
    const timeUs = playheadUs()
    const covered =
      croppingClipId(state) !== null || maskingTarget(state) !== null
    const drawn = view.drawn
    if (
      drawn.project === project &&
      drawn.selection === selection &&
      drawn.covered === covered &&
      drawn.timeUs === timeUs &&
      drawn.width === view.container.width &&
      drawn.height === view.container.height
    )
      return
    const resized =
      drawn.project?.canvas !== project.canvas ||
      drawn.width !== view.container.width ||
      drawn.height !== view.container.height
    drawn.project = project
    drawn.selection = selection
    drawn.covered = covered
    drawn.timeUs = timeUs
    drawn.width = view.container.width
    drawn.height = view.container.height
    const frame = frameOf(project)
    if (resized)
      Object.assign(elements.frame.style, {
        left: `${frame.x}px`,
        top: `${frame.y}px`,
        width: `${frame.width}px`,
        height: `${frame.height}px`,
      })
    const target = covered
      ? null
      : placementTargetAt(project, selection, timeUs, frame)
    drawn.target = target
    elements.box.hidden = target === null
    const box = target && placedBox(target.placement, target.base, frame)
    elements.safeArea.style.opacity =
      box &&
      view.drag?.started &&
      selection?.scope === 'text' &&
      outsideSafeArea(box, frame)
        ? '1'
        : '0'
    elements.member.hidden = !target?.member
    if (!target || !box) return
    if (target.member)
      placeBox(
        elements.member,
        placedBox(target.member.placement, target.member.base, frame)
      )
    const inside = timeUs >= target.startUs && timeUs < target.endUs
    drawn.inside = inside
    placeBox(elements.box, box)
    elements.box.style.opacity = inside || view.drag ? '1' : OUTSIDE_OPACITY
  }

  const schedule = () => {
    if (!view.frameId) view.frameId = requestAnimationFrame(draw)
  }

  const showGuides = (guides: Guides) => {
    elements.guideX.style.opacity = guides.centerX ? '1' : '0'
    elements.guideY.style.opacity = guides.centerY ? '1' : '0'
  }

  const end = () => {
    view.drag = null
    showGuides(NO_GUIDES)
    elements.safeArea.style.opacity = '0'
  }

  const selectedBox = () => {
    const state = editorStore.state
    const project = state.history.present
    const frame = frameOf(project)
    const target = placementTargetAt(
      project,
      currentSelection(state),
      playheadUs(),
      frame
    )
    return target && placedBox(target.placement, target.base, frame)
  }

  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || view.drag) return
    const state = editorStore.state
    const project = state.history.present
    const selected = currentSelection(state)
    const timeUs = playheadUs()
    const frame = frameOf(project)
    const point = pointIn(event, frame)
    const current = placementTargetAt(project, selected, timeUs, frame)
    const box = current && placedBox(current.placement, current.base, frame)
    const corner = selected && current && box && grabsCorner(point, box)
    const hit = corner
      ? selected
      : previewHitAt(previewTargets(project), point, frame, timeUs, selected)
    if (hit?.scope !== selected?.scope || hit?.id !== selected?.id) select(hit)
    const target = hit && placementTargetAt(project, hit, timeUs, frame)
    if (!hit || !target) return
    const center = placedBox(target.placement, target.base, frame).center
    event.preventDefault()
    elements.root.focus()
    elements.root.setPointerCapture(event.pointerId)
    transport.pause()
    view.drag = {
      pointerId: event.pointerId,
      mode: corner ? 'corner' : 'move',
      selection: hit,
      grabbed: target.placement,
      limits: target.limits,
      origin: point,
      grab: { x: point.x - center.x, y: point.y - center.y },
      timeUs,
      frame,
      started: false,
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    const drag = view.drag
    if (!drag || drag.pointerId !== event.pointerId) {
      const point = pointIn(event, frameOf(editorStore.state.history.present))
      const box = selectedBox()
      elements.root.style.cursor = !box
        ? ''
        : grabsCorner(point, box)
          ? 'nwse-resize'
          : contains(point, box)
            ? 'move'
            : ''
      return
    }
    const point = pointIn(event, drag.frame)
    const delta = { x: point.x - drag.origin.x, y: point.y - drag.origin.y }
    if (!drag.started) {
      if (Math.hypot(delta.x, delta.y) < DRAG_SLOP_PX) return
      drag.started = true
      startPreview()
    }
    const next =
      drag.mode === 'move'
        ? moved(drag.grabbed, delta, drag.frame)
        : {
            placement: cornerDragged(
              drag.grabbed,
              drag.grab,
              delta,
              drag.limits
            ),
            guides: NO_GUIDES,
          }
    showGuides(next.guides)
    previewEdit((project) =>
      applyPlacement(project, drag.selection, drag.timeUs, next.placement)
    )
  }

  const onPointerUp = (event: PointerEvent) => {
    if (view.drag?.pointerId !== event.pointerId) return
    if (view.drag.started) {
      commitPreview()
      if (view.drag.selection.scope === 'text')
        rememberCaptionPlacement(view.drag.selection.id)
    }
    end()
  }

  const onPointerCancel = (event: PointerEvent) => {
    if (view.drag?.pointerId !== event.pointerId) return
    if (view.drag.started) cancelPreview()
    end()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && view.drag) {
      if (view.drag.started) cancelPreview()
      end()
      event.preventDefault()
      return
    }
    const arrow = ARROWS[event.key]
    if (!arrow || view.drag || event.altKey || event.ctrlKey || event.metaKey)
      return
    const state = editorStore.state
    const selection = currentSelection(state)
    const timeUs = playheadUs()
    const frame = frameOf(state.history.present)
    const target = placementTargetAt(
      state.history.present,
      selection,
      timeUs,
      frame
    )
    if (!selection || !target || frame.width === 0) return
    event.preventDefault()
    const step = event.shiftKey ? BIG_NUDGE_PX : NUDGE_PX
    edit((project) =>
      applyPlacement(project, selection, timeUs, {
        ...target.placement,
        x: target.placement.x + (arrow.x * step) / frame.width,
        y: target.placement.y + (arrow.y * step) / frame.height,
      })
    )
    if (selection.scope === 'text') rememberCaptionPlacement(selection.id)
  }

  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    view.container = {
      x: entry.contentRect.x,
      y: entry.contentRect.y,
      width: entry.contentRect.width,
      height: entry.contentRect.height,
    }
    schedule()
  })
  observer.observe(elements.root)
  elements.root.addEventListener('pointerdown', onPointerDown)
  elements.root.addEventListener('pointermove', onPointerMove)
  elements.root.addEventListener('pointerup', onPointerUp)
  elements.root.addEventListener('pointercancel', onPointerCancel)
  elements.root.addEventListener('lostpointercapture', onPointerCancel)
  elements.root.addEventListener('keydown', onKeyDown)
  const subscription = editorStore.subscribe(schedule)
  const tools = toolStore.subscribe(schedule)
  const stopWatching = onPlayhead((timeUs) => {
    const target = view.drawn.target
    if (
      target &&
      (target.animated ||
        (timeUs >= target.startUs && timeUs < target.endUs) !==
          view.drawn.inside)
    )
      schedule()
  })
  schedule()

  return () => {
    subscription.unsubscribe()
    tools.unsubscribe()
    stopWatching()
    cancelAnimationFrame(view.frameId)
    observer.disconnect()
    elements.root.removeEventListener('pointerdown', onPointerDown)
    elements.root.removeEventListener('pointermove', onPointerMove)
    elements.root.removeEventListener('pointerup', onPointerUp)
    elements.root.removeEventListener('pointercancel', onPointerCancel)
    elements.root.removeEventListener('lostpointercapture', onPointerCancel)
    elements.root.removeEventListener('keydown', onKeyDown)
    if (view.drag?.started) cancelPreview()
  }
}
