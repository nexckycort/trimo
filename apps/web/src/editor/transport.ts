import { createPlayheadCell, readPlayheadUs } from './timeline/playhead'

type Playback = {
  play?: (() => void) | undefined
  setMuted?: ((muted: boolean) => void) | undefined
}

export const transport: Playback & {
  playhead: ReturnType<typeof createPlayheadCell>
  pause: () => void
} = {
  playhead: createPlayheadCell(),
  pause: () => {},
}

export const connectTransport = (
  pause: () => void,
  playback: Playback = {}
) => {
  transport.pause = pause
  transport.play = playback.play
  transport.setMuted = playback.setMuted
}

export const playheadUs = () => {
  read.us = readPlayheadUs(transport.playhead, read.us)
  return read.us
}

const read = { us: 0 }
