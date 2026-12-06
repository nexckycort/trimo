import {
  existingFile,
  type MediaJobOptions,
  runMediaJob,
} from '../derived/job.ts'
import { planMedia } from '../derived/plan.ts'

export type CutoutMatteOptions = MediaJobOptions & {
  kind: 'video' | 'image'
  proxy?: Blob
}

export const createCutoutMatte = async (options: CutoutMatteOptions) =>
  runMediaJob(
    planMedia(options, options.kind),
    options,
    () =>
      new Worker(new URL('./cutout.worker.ts', import.meta.url), {
        type: 'module',
      }),
    async () => {
      if (options.kind === 'image') return options.source
      if (options.proxy) return options.proxy
      const root = await navigator.storage.getDirectory()
      const proxies = await root.getDirectoryHandle('proxies', { create: true })
      return (
        (await existingFile(proxies, `${options.assetId}.mp4`)) ??
        options.source
      )
    }
  )
