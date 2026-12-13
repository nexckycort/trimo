import { type MediaRange, planMedia } from '../derived/plan.ts'

export const VISUALIZER_SIZE = { width: 640, height: 360 }

export type VisualizerStyle = {
  mode: 'spectrum' | 'waveform'
  color: string
  fps: number
}

export const visualizerKey = (color: string) => {
  const rgb = Number.parseInt(color.slice(1), 16)
  const red = rgb >> 16
  const green = (rgb >> 8) & 255
  const blue = rgb & 255
  return green > Math.max(red, blue) ? '#ff00ff' : '#00ff00'
}

export const planVisualizer = (range: MediaRange, style: VisualizerStyle) => {
  const plan = planMedia(range, 'video')
  const id = `viz-${range.assetId}-${range.inUs}-${range.outUs}-${style.mode}-${style.color.slice(1)}-${style.fps}`
  return { ...plan, id, name: `${id}.mp4`, uri: `media/${id}.mp4` }
}
