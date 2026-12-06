import type { Palette } from '@trimo/theme'

export type Readout = {
  memoryLabel: string
  memoryBytes: number | null
  cpuPercent: number | null
  gpuPercent: number | null
}

declare global {
  interface Performance {
    measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>
  }

  interface Window {
    trimoDemo: {
      read: () => { frames: number; largestFrameMs: number; epochMs: number }
      show: (readout: Readout) => void
      readyMs: number | null
      armExport: (seconds: number) => void
      exportStartMs: number | null
      exportDoneMs: number | null
      memory: () => number | null
    }
  }
}

export const installHud = (config: { throttle: number; palette: Palette }) => {
  Reflect.deleteProperty(window, 'showSaveFilePicker')
  const host = document.createElement('aside')
  const shadow = host.attachShadow({ mode: 'closed' })
  shadow.innerHTML = `
    <style>
      :host { position:fixed; z-index:2147483647; top:6px; left:50%;
        transform:translateX(-50%); pointer-events:none; white-space:nowrap }
      div { display:flex; align-items:center; gap:14px; padding:8px 13px;
        color:${config.palette.foreground}; background:${config.palette.popover}; border:1px solid ${config.palette.border};
        border-radius:9px; font:600 16px/1.2 system-ui,sans-serif;
        font-variant-numeric:tabular-nums }
      strong { color:${config.palette.primary}; font-weight:750 }
      span:empty { display:none }
    </style>
    <div><strong>CPU limitada ${config.throttle}×</strong><span id="ready"></span>
    <span id="fps"></span><span id="resources"></span><strong id="export"></strong></div>`
  const ready = shadow.querySelector('#ready')!
  const fps = shadow.querySelector('#fps')!
  const resources = shadow.querySelector('#resources')!
  const stopwatch = shadow.querySelector('#export')!
  const cursor = document.createElement('div')
  cursor.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;inset:0 auto auto 0;width:16px;height:16px;border:2px solid ${config.palette.primaryForeground};background:${config.palette.primarySubtle};box-shadow:0 0 0 2px ${config.palette.primary};border-radius:50%;display:none`
  const separator = ','
  const format = (value: number, places: number) =>
    value.toFixed(places).replace('.', separator)
  const epoch = () => origin + performance.now()
  const origin = performance.timeOrigin
  let frames = 0
  let previousFrame = 0
  let largestFrameMs = 0
  let readAt = epoch()
  let exportSeconds = 0
  let memoryBytes: number | null = null
  const measureMemory = () => {
    if (!performance.measureUserAgentSpecificMemory) return
    void performance.measureUserAgentSpecificMemory().then(
      (result) => {
        memoryBytes = result.bytes
        window.setTimeout(measureMemory, 10_000)
      },
      () => undefined
    )
  }
  const value = (number: number | null, suffix: string) =>
    number === null ? '—' : `${format(number, 1)}${suffix}`
  const frame = (now: number) => {
    frames += 1
    if (previousFrame)
      largestFrameMs = Math.max(largestFrameMs, now - previousFrame)
    previousFrame = now
    if (demo.readyMs === null) {
      const button = [...document.querySelectorAll('button')].find(
        (candidate) => candidate.textContent?.trim() === 'Nuevo proyecto'
      )
      if (button && !button.disabled && button.getClientRects().length) {
        demo.readyMs = performance.now()
        ready.textContent = `Inicio · ${Math.round(demo.readyMs)} ms`
      }
    }
    if (demo.exportStartMs !== null && demo.exportDoneMs === null) {
      const elapsed = epoch() - demo.exportStartMs
      const completed = [...document.querySelectorAll('[role=status]')].some(
        (node) => node.textContent === 'Exportación completa'
      )
      if (completed) demo.exportDoneMs = epoch()
      stopwatch.textContent = completed
        ? `${format(elapsed / 1000, 2)} s · ${format((exportSeconds * 1000) / elapsed, 2)}× tiempo real`
        : `Exportando · ${format(elapsed / 1000, 2)} s`
    }
    requestAnimationFrame(frame)
  }
  const demo: Window['trimoDemo'] = {
    readyMs: null,
    memory: () => memoryBytes,
    exportStartMs: null,
    exportDoneMs: null,
    read() {
      const now = epoch()
      fps.textContent = `${Math.round((frames * 1000) / (now - readAt))} FPS UI · ${(now - readAt > 0 && frames ? (now - readAt) / frames : 0).toFixed(1)} ms`
      const snapshot = { frames, largestFrameMs, epochMs: now }
      frames = 0
      largestFrameMs = 0
      readAt = now
      return snapshot
    },
    show(readout) {
      resources.textContent = [
        `${readout.memoryLabel} ${value(readout.memoryBytes === null ? null : readout.memoryBytes / 1048576, ' MiB')}`,
        `CPU Chrome ${value(readout.cpuPercent, '%')}`,
        ...(readout.gpuPercent === null
          ? []
          : [`GPU render ${value(readout.gpuPercent, '%')}`]),
      ].join('   ·   ')
    },
    armExport(duration) {
      exportSeconds = duration
    },
  }
  window.trimoDemo = demo
  window.addEventListener('DOMContentLoaded', () => {
    document.body.append(host, cursor)
    window.setTimeout(measureMemory, 5000)
  })
  window.addEventListener(
    'pointermove',
    (event) => {
      cursor.style.display = 'block'
      cursor.style.transform = `translate(${event.clientX - 8}px,${event.clientY - 8}px)`
    },
    { passive: true }
  )
  window.addEventListener(
    'click',
    (event) => {
      if (
        !exportSeconds ||
        demo.exportStartMs !== null ||
        !(event.target instanceof Element)
      )
        return
      const button = event.target.closest('[role=dialog] button')
      if (button?.textContent?.trim() === 'Exportar')
        demo.exportStartMs = epoch()
    },
    true
  )
  requestAnimationFrame(frame)
}
