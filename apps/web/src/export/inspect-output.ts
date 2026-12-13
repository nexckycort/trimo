import type { ExportReport } from '@trimo/agent'
import {
  gifCentiseconds,
  gifFrameCount,
  gifSize,
  type ExportSettings,
  type Project,
} from '@trimo/core'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { runAnalysis } from '@/agent/analysis/analyze-media'
import type { ProjectExport } from './export-job'
import { inspectExport } from './export-report'

export type OutputReport = {
  durationUs: number
  width: number | null
  height: number | null
  integratedLufs: number | null
  truePeakDbtp: number | null
  report?: typeof ExportReport.Type
}

export async function inspectOutput(
  result: ProjectExport,
  project: Project,
  settings: ExportSettings,
  durationUs: number,
  signal: AbortSignal
): Promise<OutputReport> {
  const silent = { integratedLufs: null, truePeakDbtp: null }
  if (result.container === 'fcpxml')
    return { durationUs, width: null, height: null, ...silent }
  if (result.container === 'gif') {
    const size = gifSize(project.canvas, settings.gif.width)
    const frames = gifFrameCount(durationUs, settings.gif.fps)
    return {
      durationUs: Array.from({ length: frames }, (_, frame) =>
        gifCentiseconds(frame, settings.gif.fps)
      ).reduce((sum, delay) => sum + delay * 10_000, 0),
      width: size.width,
      height: size.height,
      ...silent,
    }
  }
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(result.file),
  })
  try {
    const [seconds, video] = await Promise.all([
      input.computeDuration(),
      input.getPrimaryVideoTrack(),
    ])
    const [measured, report] = await Promise.all([
      measureLoudness(result, seconds, signal),
      result.container === 'mp4' || result.container === 'm4a'
        ? inspectExport(result.file)
        : undefined,
    ])
    return {
      durationUs: Math.round(seconds * 1_000_000),
      width: video?.displayWidth ?? null,
      height: video?.displayHeight ?? null,
      ...measured,
      ...(report && { report }),
    }
  } finally {
    input.dispose()
  }
}

async function measureLoudness(
  result: ProjectExport,
  seconds: number,
  signal: AbortSignal
) {
  const measured = await runAnalysis(
    {
      file: file(result),
      startUs: 0,
      endUs: Math.round(seconds * 1_000_000),
      video: false,
      kinds: ['loudness'],
    },
    signal
  )
  return {
    integratedLufs: measured.audio?.integratedLufs ?? null,
    truePeakDbtp: measured.audio?.truePeakDbtp ?? null,
  }
}

const file = (result: ProjectExport) =>
  result.file instanceof File
    ? result.file
    : new File([result.file], result.name)
