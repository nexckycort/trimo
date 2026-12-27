import {
  onPlayhead,
  pausePlayback,
  play,
  seekPlayback,
  transportGeneration,
} from '../playback'

const watching = { stop: () => {} }

export const previewAnimation = (range: { fromUs: number; toUs: number }) => {
  watching.stop()
  seekPlayback(range.fromUs)
  play()
  const generation = transportGeneration()
  watching.stop = onPlayhead((timeUs) => {
    const superseded = transportGeneration() !== generation
    if (!superseded && timeUs < range.toUs) return
    queueMicrotask(() => {
      watching.stop()
      if (transportGeneration() === generation) pausePlayback()
    })
  })
}
