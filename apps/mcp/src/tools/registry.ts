import type { Schema } from 'effect'

export type ToolContext = {
  signal?: AbortSignal
  onProgress?: (progress: number, message?: string) => void
}

export type ToolDefinition = {
  name: string
  title: string
  description: string
  input: Schema.ConstraintDecoder<unknown>
  output?: Schema.ConstraintDecoder<unknown>
  run: (input: unknown, context: ToolContext) => Promise<unknown>
}
