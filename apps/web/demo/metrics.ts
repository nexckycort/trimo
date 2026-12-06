import { readdir } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import type { CDPSession, Page } from 'playwright'

const cores = availableParallelism()

const rendererPss = async (pid: number) => {
  const report = await Bun.file(`/proc/${pid}/smaps_rollup`)
    .text()
    .catch(() => '')
  const pss = /^Pss:\s+(\d+) kB/m.exec(report)
  return pss ? Number(pss[1]) * 1024 : null
}

const gpuCounters = async (pid: number): Promise<Record<string, number>> => {
  const dir = `/proc/${pid}/fdinfo`
  const entries = await readdir(dir).catch(() => [])
  const clients = new Map<string, number>()
  for (const fd of entries) {
    const info = await Bun.file(`${dir}/${fd}`)
      .text()
      .catch(() => '')
    const client = /^drm-client-id:\s+(\d+)/m.exec(info)?.[1]
    const ns = /^drm-engine-(?:render|rcs0):\s+(\d+) ns/m.exec(info)?.[1]
    if (client && ns) clients.set(client, Number(ns))
  }
  return Object.fromEntries(clients)
}

const readMetrics = async (
  page: Page,
  tab: CDPSession,
  browser: CDPSession
) => {
  const [frame, perf, processes] = await Promise.all([
    page.evaluate(() => ({
      ...window.trimoDemo.read(),
      agentMemoryBytes: window.trimoDemo.memory(),
    })),
    tab.send('Performance.getMetrics'),
    browser.send('SystemInfo.getProcessInfo'),
  ])
  const renderers = processes.processInfo.filter(
    (proc) => proc.type === 'renderer'
  )
  const gpu = processes.processInfo.find(
    (proc) => proc.type === 'GPU' || proc.type === 'gpu'
  )
  const renderer = renderers.length === 1 ? renderers[0] : undefined
  const [pss, gpuEngineNs] = await Promise.all([
    renderer ? rendererPss(renderer.id) : null,
    gpuCounters(gpu?.id ?? -1),
  ])
  return {
    ...frame,
    sampledAtMs: Date.now(),
    processes: processes.processInfo,
    tabMetrics: perf.metrics,
    rendererPssBytes: pss,
    gpuEngineNs,
  }
}

type Raw = Awaited<ReturnType<typeof readMetrics>>

const derive = (raw: Raw, prior: Raw | undefined) => {
  const elapsedMs = prior ? raw.sampledAtMs - prior.sampledAtMs : 0
  const elapsedUiMs = prior ? raw.epochMs - prior.epochMs : 0
  const old = new Map(prior?.processes.map((proc) => [proc.id, proc.cpuTime]))
  const cpuSeconds = raw.processes.reduce((total, proc) => {
    const previous = old.get(proc.id)
    return (
      total +
      (previous === undefined ? 0 : Math.max(0, proc.cpuTime - previous))
    )
  }, 0)
  const gpuDeltas = Object.entries(raw.gpuEngineNs).flatMap(([client, ns]) => {
    const previous = prior?.gpuEngineNs[client]
    return previous === undefined ? [] : [Math.max(0, ns - previous)]
  })
  return {
    fps: elapsedUiMs > 0 ? (raw.frames * 1000) / elapsedUiMs : null,
    meanFrameMs:
      elapsedUiMs > 0 && raw.frames ? elapsedUiMs / raw.frames : null,
    memoryLabel:
      raw.agentMemoryBytes !== null
        ? 'RAM pestaña'
        : raw.rendererPssBytes === null
          ? 'Heap JS'
          : 'PSS pestaña',
    memoryBytes:
      raw.agentMemoryBytes ??
      raw.rendererPssBytes ??
      raw.tabMetrics.find((m) => m.name === 'JSHeapUsedSize')?.value ??
      null,
    cpuPercent:
      elapsedMs > 0 ? (cpuSeconds * 100_000) / (elapsedMs * cores) : null,
    gpuPercent:
      elapsedMs > 0 && gpuDeltas.length
        ? (Math.max(...gpuDeltas) / (elapsedMs * 1_000_000)) * 100
        : null,
  }
}

export const trackMetrics = (
  page: Page,
  tab: CDPSession,
  browser: CDPSession
) => {
  const data: (Raw & ReturnType<typeof derive>)[] = []
  const errors: string[] = []
  const state = { running: true }
  const task = (async () => {
    while (state.running) {
      const raw = await readMetrics(page, tab, browser).catch(
        (error: unknown) => {
          errors.push(String(error))
          return null
        }
      )
      if (raw) {
        const readout = derive(raw, data.at(-1))
        data.push({ ...raw, ...readout })
        await page
          .evaluate((values) => window.trimoDemo.show(values), readout)
          .catch((error: unknown) => errors.push(String(error)))
      }
      await Bun.sleep(1000)
    }
  })()
  return {
    data,
    cores,
    errors,
    async stop() {
      state.running = false
      await task
    },
  }
}
