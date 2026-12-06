import { createPlayheadCell, readPlayheadUs } from './timeline/playhead'

export const transport = {
  playhead: createPlayheadCell(),
  pause: () => {},
}

export const connectTransport = (pause: () => void) => {
  transport.pause = pause
}

export const playheadUs = () => {
  read.us = readPlayheadUs(transport.playhead, read.us)
  return read.us
}

const read = { us: 0 }
