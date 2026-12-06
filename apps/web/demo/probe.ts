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
  cursor.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;inset:0 auto auto 0;width:16px;height:16px;border:2px solid ${palette.primaryForeground};background:${palette.primarySubtle};box-shadow:0 0 0 2px ${palette.primary};border-radius:50%;display:none`
  window.addEventListener('DOMContentLoaded', () =>
    document.body.append(cursor)
  )
  window.addEventListener(
    'pointermove',
    (event) => {
      cursor.style.display = 'block'
      cursor.style.transform = `translate(${event.clientX - 8}px,${event.clientY - 8}px)`
    },
    { passive: true }
  )
}
