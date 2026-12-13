import { Schema } from 'effect'
import { getSchema, SchemaInput } from './schema.ts'

export const printSchema = (op: string | undefined) => {
  const decoded = Schema.decodeUnknownResult(SchemaInput)(
    op === undefined ? {} : { op }
  )
  if (decoded._tag === 'Failure') {
    process.stderr.write(`Unknown edit operation: ${op}\n`)
    return 1
  }
  process.stdout.write(`${JSON.stringify(getSchema(decoded.success.op))}\n`)
  return 0
}
