import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const execute = promisify(execFile)
export type VisualizerMode = 'spectrum' | 'waveform'
export type VisualizerOptions = {
  mode: VisualizerMode
  color: string
  sourceStartUs: number
  durationUs: number
  fps: number
}

export function visualizerArgs(
  source: string,
  output: string,
  options: VisualizerOptions
): { args: string[]; chroma: string } {
  const { mode, color, sourceStartUs, durationUs, fps } = options
  if (
    !/^#[a-f0-9]{6}$/i.test(color) ||
    !['spectrum', 'waveform'].includes(mode) ||
    !Number.isSafeInteger(sourceStartUs) ||
    sourceStartUs < 0 ||
    !Number.isSafeInteger(durationUs) ||
    durationUs < 500_000 ||
    durationUs > 60_000_000 ||
    !Number.isInteger(fps) ||
    fps < 24 ||
    fps > 60
  )
    throw new Error('Invalid visualizer settings')
  const rgb = Number.parseInt(color.slice(1), 16)
  const green = (rgb >> 8) & 255,
    red = rgb >> 16,
    blue = rgb & 255
  const chroma = green > Math.max(red, blue) ? '#ff00ff' : '#00ff00'
  const frameCount = Math.ceil((durationUs * fps) / 1e6)
  const seconds = ((frameCount + 2) / fps).toFixed(6)
  const common = `s=640x360:r=${fps}:colors=0x${color.slice(1)}`
  const visualization =
    mode === 'spectrum'
      ? `showfreqs=${common}:mode=bar:fscale=log:ascale=sqrt`
      : `showwaves=${common}:mode=cline:scale=sqrt:draw=full`
  const graph = `color=c=0x${chroma.slice(1)}:s=640x360:r=${fps}[bg];[0:a:0]aformat=channel_layouts=mono,apad,atrim=duration=${seconds},asetpts=PTS-STARTPTS,${visualization},setpts=PTS-STARTPTS[viz];[bg][viz]overlay=shortest=1:format=auto,format=yuv420p[v]`
  return {
    chroma,
    args: [
      '-nostdin',
      '-v',
      'error',
      '-ss',
      (sourceStartUs / 1e6).toFixed(6),
      '-i',
      source,
      '-filter_complex_threads',
      '1',
      '-filter_complex',
      graph,
      '-map',
      '[v]',
      '-r',
      String(fps),
      '-frames:v',
      String(frameCount),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-threads',
      '2',
      '-movflags',
      '+faststart',
      '-an',
      '-y',
      output,
    ],
  }
}

export async function renderAudioVisualizer(
  source: string,
  output: string,
  options: VisualizerOptions,
  signal?: AbortSignal
) {
  const { args, chroma } = visualizerArgs(source, output, options)
  await execute('ffmpeg', args, {
    signal,
    timeout: 120_000,
    maxBuffer: 256 * 1024,
  })
  return chroma
}
