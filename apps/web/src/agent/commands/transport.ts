import { Schema } from 'effect'
import {
  pausePlayback,
  play,
  playheadUs,
  seekPlayback,
  playbackStore,
} from '@/editor/playback'
import { decodeParams } from '../decode-params'
import type { AgentCommandHandler } from '../dispatch'
import { transportResult } from './model'

const TransportParams = Schema.Union([
  Schema.Struct({
    action: Schema.Literal('seek'),
    timeUs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  }),
  Schema.Struct({ action: Schema.Literal('play') }),
  Schema.Struct({ action: Schema.Literal('pause') }),
])

export const transport: AgentCommandHandler = (params) => {
  const command = decodeParams(
    TransportParams,
    params,
    'Invalid transport request'
  )
  if (command.action === 'seek') seekPlayback(command.timeUs)
  if (command.action === 'play') play()
  if (command.action === 'pause') pausePlayback()
  return transportResult(playbackStore.state.playing, playheadUs())
}
