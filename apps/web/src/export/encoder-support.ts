export type EncoderProbe =
  | { kind: 'video'; config: VideoEncoderConfig }
  | { kind: 'audio'; config: AudioEncoderConfig }

export type ProbeRequest = { id: number; probe: EncoderProbe }
export type ProbeResponse = { id: number; supported: boolean }

const results = new Map<string, Promise<boolean>>()
const channel = {
  worker: null as Worker | null,
  next: 0,
  pending: new Map<number, (supported: boolean) => void>(),
}

export const isEncoderSupported = (probe: EncoderProbe) => {
  const key = JSON.stringify(probe)
  const cached = results.get(key)
  if (cached) return cached
  const result = new Promise<boolean>((resolve) => {
    const id = channel.next++
    channel.pending.set(id, resolve)
    probeWorker().postMessage({ id, probe } satisfies ProbeRequest, [])
  })
  results.set(key, result)
  return result
}

const probeWorker = () => {
  if (channel.worker) return channel.worker
  const worker = new Worker(
    new URL('./encoder-support.worker.ts', import.meta.url),
    { type: 'module' }
  )
  worker.addEventListener('message', (event: MessageEvent<ProbeResponse>) => {
    channel.pending.get(event.data.id)?.(event.data.supported)
    channel.pending.delete(event.data.id)
  })
  worker.addEventListener('error', () => {
    worker.terminate()
    channel.worker = null
    results.clear()
    channel.pending.forEach((resolve) => resolve(false))
    channel.pending.clear()
  })
  channel.worker = worker
  return worker
}
