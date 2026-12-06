import { createPlayheadCell, readPlayheadUs } from './timeline/playhead'

type Playback = {
  play: () => void
  setMuted: (muted: boolean) => void
  isPlaying: () => boolean
  readClockUs: () => number
}

export const transport: Playback & {
  playhead: ReturnType<typeof createPlayheadCell>
  pause: () => void
} = {
  playhead: createPlayheadCell(),
  pause: () => {},
  play: () => {},
  setMuted: () => {},
  isPlaying: () => false,
  readClockUs: () => playheadUs(),
}

export const connectTransport = (pause: () => void, playback: Playback) => {
  transport.pause = pause
  transport.play = playback.play
  transport.setMuted = playback.setMuted
  transport.isPlaying = playback.isPlaying
  transport.readClockUs = playback.readClockUs
}

export const playheadUs = () => {
  read.us = readPlayheadUs(transport.playhead, read.us)
  return read.us
}

const read = { us: 0 }
