import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'

export const decodeParams = <A>(
  schema: Schema.ConstraintDecoder<A>,
  params: unknown,
  message: string
) => {
  const decoded = Schema.decodeUnknownResult(schema)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError('bad_request', message, String(decoded.failure))
  return decoded.success
}
