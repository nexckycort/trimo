import { readdir } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import type { CDPSession, Page } from 'playwright'

const cores = availableParallelism()
const intervalMs = 333
const memoryEvery = 3

const pss = async (pid: number) => {
  const report = await Bun.file(`/proc/${pid}/smaps_rollup`)
    .text()
    .catch(() => '')
  const match = /^Pss:\s+(\d+) kB/m.exec(report)
  return match ? Number(match[1]) * 1024 : null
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
  browser: CDPSession,
  withMemory: boolean
) => {
  const [frame, info] = await Promise.all([
    page.evaluate(() => window.trimoDemo.read()),
    browser.send('SystemInfo.getProcessInfo'),
  ])
  const processes = info.processInfo.map((proc) => ({
    id: proc.id,
    type: proc.type,
    cpuTime: proc.cpuTime,
  }))
  const gpu = processes.find((proc) => proc.type.toLowerCase() === 'gpu')
  const renderers = processes.filter((proc) => proc.type === 'renderer')
  const [rendererPss, gpuPssBytes, gpuEngineNs] = await Promise.all([
    withMemory
      ? Promise.all(renderers.map((proc) => pss(proc.id)))
      : Promise.resolve([]),
    withMemory && gpu ? pss(gpu.id) : null,
    gpuCounters(gpu?.id ?? -1),
  ])
  const tabPss = rendererPss.filter((bytes) => bytes !== null)
  return {
    ...frame,
    sampledAtMs: Date.now(),
    processes,
    tabPssBytes: tabPss.length ? Math.max(...tabPss) : null,
    gpuPssBytes,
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
    cpuPercent:
      elapsedMs > 0 ? (cpuSeconds * 100_000) / (elapsedMs * cores) : null,
    gpuPercent:
      elapsedMs > 0 && gpuDeltas.length
        ? (Math.max(...gpuDeltas) / (elapsedMs * 1_000_000)) * 100
        : null,
  }
}

export type Sample = Raw & ReturnType<typeof derive>

export const trackMetrics = (page: Page, browser: CDPSession) => {
  const data: Sample[] = []
  const errors: string[] = []
  const state = { running: true }
  const task = (async () => {
    for (let tick = 0; state.running; tick += 1) {
      const started = Date.now()
      const raw = await readMetrics(
        page,
        browser,
        tick % memoryEvery === 0
      ).catch((error: unknown) => {
        errors.push(String(error))
        return null
      })
      if (raw) data.push({ ...raw, ...derive(raw, data.at(-1)) })
      await Bun.sleep(Math.max(0, intervalMs - (Date.now() - started)))
    }
  })()
  return {
    data,
    cores,
    intervalMs,
    errors,
    async stop() {
      state.running = false
      await task
    },
  }
}
