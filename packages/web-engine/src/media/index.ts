import type { MediaCommand, MediaSources } from './protocol.ts'

export type MediaWorker = ReturnType<typeof createMediaWorker>

export const createMediaWorker = () => {
  const worker = new Worker(new URL('./media.worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (command: MediaCommand, transfer: Transferable[] = []) =>
    worker.postMessage(command, transfer)
  return {
    connect: (port: MessagePort) => send({ type: 'connect', port }, [port]),
    setSources: (sources: MediaSources) => send({ type: 'sources', sources }),
    dispose: () => worker.terminate(),
  }
}
