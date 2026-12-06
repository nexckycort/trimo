import type { Palette } from '@trimo/theme'

declare global {
  interface Window {
    trimoDemo: {
      read: () => { frames: number; largestFrameMs: number; epochMs: number }
      readyMs: number | null
      exportStartMs: number | null
      exportDoneMs: number | null
    }
  }
}

export const installProbe = (palette: Palette) => {
  Reflect.deleteProperty(window, 'showSaveFilePicker')
  const origin = performance.timeOrigin
  const epoch = () => origin + performance.now()
  const counter = { frames: 0, previous: 0, largest: 0 }
  const demo: Window['trimoDemo'] = {
    readyMs: null,
    exportStartMs: null,
    exportDoneMs: null,
    read() {
      const snapshot = {
        frames: counter.frames,
        largestFrameMs: counter.largest,
        epochMs: epoch(),
      }
      counter.frames = 0
      counter.largest = 0
      return snapshot
    },
  }
  window.trimoDemo = demo
  const frame = (now: number) => {
    counter.frames += 1
    if (counter.previous)
      counter.largest = Math.max(counter.largest, now - counter.previous)
    counter.previous = now
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  const startup = (now: number) => {
    const button = [...document.querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === 'Nuevo proyecto'
    )
    if (button && !button.disabled && button.getClientRects().length) {
      demo.readyMs = now
      return
    }
    requestAnimationFrame(startup)
  }
  requestAnimationFrame(startup)

  const completion = new MutationObserver(() => {
    const done = [...document.querySelectorAll('[role=status]')].some(
      (node) => node.textContent === 'Exportación completa'
    )
    if (!done) return
    demo.exportDoneMs = epoch()
    completion.disconnect()
  })
  window.addEventListener(
    'click',
    (event) => {
      if (demo.exportStartMs !== null || !(event.target instanceof Element))
        return
      const button = event.target.closest('[role=dialog] button')
      if (button?.textContent?.trim() !== 'Exportar') return
      demo.exportStartMs = epoch()
      completion.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      })
    },
    true
  )

  const cursor = document.createElement('div')
  cursor.style.cssText =
    'position:fixed;z-index:2147483647;pointer-events:none;inset:0 auto auto 0;width:34px;height:40px;display:none;transition:scale 90ms;transform-origin:3px 3px'
  cursor.innerHTML = `<svg viewBox="0 0 34 40" width="34" height="40"><path d="M3 3 L3 33 L11 25 L17 38 L23 35 L17 23 L29 23 Z" fill="${palette.foreground}" stroke="${palette.background}" stroke-width="2.5" stroke-linejoin="round"/></svg>`
  const ripple = (x: number, y: number) => {
    const ring = document.createElement('div')
    ring.style.cssText = `position:fixed;z-index:2147483646;pointer-events:none;left:${x - 28}px;top:${y - 28}px;width:56px;height:56px;border-radius:50%;border:4px solid ${palette.primary};background:${palette.primarySubtle}`
    document.body.append(ring)
    ring.animate(
      [
        { scale: 0.25, opacity: 1 },
        { scale: 1.5, opacity: 0 },
      ],
      { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }
    ).onfinish = () => ring.remove()
  }
  window.addEventListener('DOMContentLoaded', () =>
    document.body.append(cursor)
  )
  window.addEventListener(
    'pointermove',
    (event) => {
      cursor.style.display = 'block'
      cursor.style.translate = `${event.clientX - 3}px ${event.clientY - 3}px`
    },
    { passive: true, capture: true }
  )
  window.addEventListener(
    'pointerdown',
    (event) => {
      cursor.style.scale = '0.85'
      ripple(event.clientX, event.clientY)
    },
    { passive: true, capture: true }
  )
  window.addEventListener(
    'pointerup',
    () => {
      cursor.style.scale = '1'
    },
    { passive: true, capture: true }
  )
}
