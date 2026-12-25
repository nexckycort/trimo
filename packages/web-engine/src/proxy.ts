import type { PreviewActivity } from './activity.ts'
import { withMediaJob } from './derived/queue.ts'

const previews = new Set<PreviewActivity>()
const workers = new Set<Worker>()

export const watchPreview = (activity: PreviewActivity) => {
  previews.add(activity)
  workers.forEach((worker) =>
    worker.postMessage({ previews: [...previews] }, [])
  )
  return () => {
    previews.delete(activity)
    workers.forEach((worker) =>
      worker.postMessage({ previews: [...previews] }, [])
    )
  }
}

export const followPreviews = (worker: Worker) => {
  workers.add(worker)
  worker.postMessage({ previews: [...previews] }, [])
  return () => {
    workers.delete(worker)
  }
}

export const createProxy = (
  assetId: string,
  source: Blob,
  onProgress?: (progress: number) => void
): Promise<File> => {
  if (!assetId || /[/\\]/.test(assetId))
    return Promise.reject(new Error('Invalid proxy asset ID'))
  return withMediaJob(
    () =>
      new Promise<File>((resolve, reject) => {
        const worker = new Worker(
          new URL('./proxy.worker.ts', import.meta.url),
          { type: 'module' }
        )
        const finish = () => {
          workers.delete(worker)
          worker.terminate()
        }
        worker.addEventListener(
          'message',
          (event: MessageEvent<File | string | number>) => {
            if (typeof event.data === 'number') return onProgress?.(event.data)
            finish()
            if (typeof event.data === 'string') reject(new Error(event.data))
            if (event.data instanceof File) resolve(event.data)
          }
        )
        worker.addEventListener('error', (error) => {
          finish()
          reject(new Error(error.message))
        })
        workers.add(worker)
        worker.postMessage({ assetId, source, previews: [...previews] }, [])
      })
  )
}
