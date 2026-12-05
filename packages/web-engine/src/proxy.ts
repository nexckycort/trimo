let pending = Promise.resolve()

export const createProxy = (assetId: string, source: Blob): Promise<File> => {
  if (!assetId || /[/\\]/.test(assetId))
    return Promise.reject(new Error('Invalid proxy asset ID'))
  const job = pending.then(
    () =>
      new Promise<File>((resolve, reject) => {
        const worker = new Worker(
          new URL('./proxy.worker.ts', import.meta.url),
          { type: 'module' }
        )
        worker.addEventListener(
          'message',
          (event: MessageEvent<File | string>) => {
            worker.terminate()
            if (typeof event.data === 'string') reject(new Error(event.data))
            if (event.data instanceof File) resolve(event.data)
          }
        )
        worker.addEventListener('error', (error) => {
          worker.terminate()
          reject(new Error(error.message))
        })
        worker.postMessage({ assetId, source }, [])
      })
  )
  pending = job.then(
    () => undefined,
    () => undefined
  )
  return job
}
