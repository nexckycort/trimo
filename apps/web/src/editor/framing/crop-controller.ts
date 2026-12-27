import {
  type Crop,
  type Project,
  setClipCrop,
  type CropGrab,
} from '@trimo/core'
import {
  cancelPreview,
  commitPreview,
  editorStore,
  liveProject,
  previewEdit,
  startPreview,
} from '../editor-store'
import { containedFrame } from '../preview/transform-math'
import { transport } from '../transport'
import { cropWindow, GRAB_CURSORS, uncroppedRect } from './crop-box-math'
import { croppingClipId, cropRatioOf } from './crop-store'
import { cropAspect, cropGrabAt, dragCrop } from './framing-math'

type Drag = {
  pointerId: number
  clipId: string
  grab: CropGrab
  start: Crop
  origin: { x: number; y: number }
  rect: ReturnType<typeof uncroppedRect>
  aspect: number | null
  started: boolean
}

const GRAB_SLOP_PX = 12
const DRAG_SLOP_PX = 2

const grabAt = (
  point: { x: number; y: number },
  rect: ReturnType<typeof uncroppedRect>,
  crop: Crop
) =>
  cropGrabAt(
    (point.x - rect.x) / rect.width,
    (point.y - rect.y) / rect.height,
    crop,
    GRAB_SLOP_PX / Math.max(1, Math.min(rect.width, rect.height))
  )

export const mountCropBox = (elements: {
  root: HTMLElement
  window: HTMLElement
}) => {
  const view = {
    container: { width: 0, height: 0 },
    drag: null as Drag | null,
    frameId: 0,
    drawn: { project: null as Project | null, width: -1, height: -1 },
  }

  const target = (project: Project) => {
    const clipId = croppingClipId()
    const clip = clipId && project.clips.find((item) => item.id === clipId)
    const asset = clip && project.assets[clip.assetId]
    if (!clip || !asset || asset.width <= 0 || asset.height <= 0) return null
    return {
      clip,
      source: { width: asset.width, height: asset.height },
      rect: uncroppedRect(
        containedFrame(project.canvas, view.container),
        asset
      ),
    }
  }

  const pointOf = (event: PointerEvent) => {
    const bounds = elements.root.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  const draw = () => {
    view.frameId = requestAnimationFrame(draw)
    const project = liveProject(editorStore.state)
    const drawn = view.drawn
    if (
      drawn.project === project &&
      drawn.width === view.container.width &&
      drawn.height === view.container.height
    )
      return
    view.drawn = {
      project,
      width: view.container.width,
      height: view.container.height,
    }
    const current = target(project)
    elements.window.hidden = current === null
    if (!current) return
    const box = cropWindow(current.rect, current.clip.crop)
    Object.assign(elements.window.style, {
      transform: `translate(${box.x}px, ${box.y}px)`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    })
  }

  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || view.drag) return
    const current = target(editorStore.state.history.present)
    if (!current) return
    const point = pointOf(event)
    event.preventDefault()
    elements.root.focus()
    elements.root.setPointerCapture(event.pointerId)
    transport.pause()
    view.drag = {
      pointerId: event.pointerId,
      clipId: current.clip.id,
      grab: grabAt(point, current.rect, current.clip.crop),
      start: current.clip.crop,
      origin: point,
      rect: current.rect,
      aspect: cropAspect(cropRatioOf(current.clip.id), current.source),
      started: false,
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    const drag = view.drag
    const point = pointOf(event)
    if (!drag || drag.pointerId !== event.pointerId) {
      const current = target(editorStore.state.history.present)
      elements.root.style.cursor = current
        ? GRAB_CURSORS[grabAt(point, current.rect, current.clip.crop)]
        : ''
      return
    }
    const dx = point.x - drag.origin.x
    const dy = point.y - drag.origin.y
    if (!drag.started) {
      if (Math.hypot(dx, dy) < DRAG_SLOP_PX) return
      drag.started = true
      startPreview()
    }
    const crop = dragCrop(
      drag.start,
      drag.grab,
      dx / drag.rect.width,
      dy / drag.rect.height,
      drag.aspect
    )
    previewEdit((project) => setClipCrop(project, drag.clipId, crop))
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
    if (event.key !== 'Escape' || !view.drag) return
    event.preventDefault()
    event.stopPropagation()
    end(false)
  }

  const observer = new ResizeObserver(([entry]) => {
    if (entry)
      view.container = {
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }
  })
  observer.observe(elements.root)
  elements.root.addEventListener('pointerdown', onPointerDown)
  elements.root.addEventListener('pointermove', onPointerMove)
  elements.root.addEventListener('pointerup', onPointerUp)
  elements.root.addEventListener('pointercancel', onPointerCancel)
  elements.root.addEventListener('lostpointercapture', onPointerCancel)
  elements.root.addEventListener('keydown', onKeyDown)
  view.frameId = requestAnimationFrame(draw)

  return () => {
    cancelAnimationFrame(view.frameId)
    observer.disconnect()
    elements.root.removeEventListener('pointerdown', onPointerDown)
    elements.root.removeEventListener('pointermove', onPointerMove)
    elements.root.removeEventListener('pointerup', onPointerUp)
    elements.root.removeEventListener('pointercancel', onPointerCancel)
    elements.root.removeEventListener('lostpointercapture', onPointerCancel)
    elements.root.removeEventListener('keydown', onKeyDown)
    end(false)
  }
}
