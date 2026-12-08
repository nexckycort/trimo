import type { ScrollThumb } from './view'

export const MIN_THUMB_PX = 24

export const thumbTravel = (thumb: ScrollThumb) =>
  thumb.size >= 1 ? 0 : thumb.start / (1 - thumb.size)

export const pagedThumbStart = (thumb: ScrollThumb, forward: boolean) =>
  forward ? thumb.start + thumb.size : thumb.start - thumb.size

export const draggedThumbStart = (
  thumb: ScrollThumb,
  dragPx: number,
  track: { trackPx: number; thumbPx: number }
) => {
  const freePx = track.trackPx - track.thumbPx
  if (freePx <= 0) return thumb.start
  return thumb.start + (dragPx * (1 - thumb.size)) / freePx
}

export const createScrollbar = (
  track: HTMLElement,
  scrollTo: (start: number, held: boolean) => void
) => {
  const thumb = document.createElement('div')
  thumb.className =
    'absolute inset-y-0.5 rounded-full bg-muted-foreground/35 transition-colors hover:bg-muted-foreground/60 data-[dragging]:bg-muted-foreground/70'
  thumb.hidden = true
  track.append(thumb)
  const shown = { thumb: { start: 0, size: 1 } }
  const drag = {
    pointerId: null as number | null,
    fromX: 0,
    from: shown.thumb,
    trackPx: 0,
    thumbPx: 0,
    last: 0,
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || thumb.hidden) return
    event.preventDefault()
    if (event.target !== thumb) {
      scrollTo(
        pagedThumbStart(
          shown.thumb,
          event.clientX > thumb.getBoundingClientRect().right
        ),
        false
      )
      return
    }
    track.setPointerCapture(event.pointerId)
    drag.pointerId = event.pointerId
    drag.fromX = event.clientX
    drag.from = shown.thumb
    drag.last = shown.thumb.start
    drag.trackPx = track.clientWidth
    drag.thumbPx = thumb.offsetWidth
    thumb.dataset.dragging = ''
  }
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== drag.pointerId) return
    drag.last = draggedThumbStart(drag.from, event.clientX - drag.fromX, drag)
    scrollTo(drag.last, true)
  }
  const onPointerEnd = (event: PointerEvent) => {
    if (event.pointerId !== drag.pointerId) return
    drag.pointerId = null
    delete thumb.dataset.dragging
    scrollTo(drag.last, false)
  }
  track.addEventListener('pointerdown', onPointerDown)
  track.addEventListener('pointermove', onPointerMove)
  track.addEventListener('lostpointercapture', onPointerEnd)

  return {
    show: (next: ScrollThumb) => {
      shown.thumb = next
      thumb.hidden = next.size >= 1
      const width = `max(${MIN_THUMB_PX}px, ${next.size * 100}%)`
      thumb.style.width = width
      thumb.style.left = `calc((100% - ${width}) * ${thumbTravel(next)})`
    },
    dispose: () => {
      track.removeEventListener('pointerdown', onPointerDown)
      track.removeEventListener('pointermove', onPointerMove)
      track.removeEventListener('lostpointercapture', onPointerEnd)
      thumb.remove()
    },
  }
}
