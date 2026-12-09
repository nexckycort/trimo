import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import {
  pausePlayback,
  play,
  playheadUs,
  seekPlayback,
  playbackStore,
} from '@/editor/playback'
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
  const decoded = Schema.decodeUnknownResult(TransportParams)(params)
  if (decoded._tag !== 'Success')
    throw new AgentError(
      'bad_request',
      'Invalid transport request',
      String(decoded.failure)
    )
  const command = decoded.success
  if (command.action === 'seek') seekPlayback(command.timeUs)
  if (command.action === 'play') play()
  if (command.action === 'pause') pausePlayback()
  return transportResult(playbackStore.state.playing, playheadUs())
}
