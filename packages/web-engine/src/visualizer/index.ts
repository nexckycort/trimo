import { type MediaJobOptions, runMediaJob } from '../derived/job.ts'
import { planVisualizer, type VisualizerStyle } from './style.ts'

export type AudioVisualizerOptions = MediaJobOptions & {
  style: VisualizerStyle
}

export const createAudioVisualizer = async (options: AudioVisualizerOptions) =>
  runMediaJob(
    planVisualizer(options, options.style),
    options,
    () =>
      new Worker(new URL('./visualizer.worker.ts', import.meta.url), {
        type: 'module',
      })
  )
