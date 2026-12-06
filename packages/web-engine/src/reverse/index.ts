import { type MediaJobOptions, runMediaJob } from '../derived/job.ts'
import { planMedia } from '../derived/plan.ts'

export const createReversedMedia = async (options: MediaJobOptions) =>
  runMediaJob(
    planMedia(options, 'reverse'),
    options,
    () =>
      new Worker(new URL('./reverse.worker.ts', import.meta.url), {
        type: 'module',
      })
  )
