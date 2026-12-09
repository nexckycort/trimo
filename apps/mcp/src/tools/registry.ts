import type { Schema } from 'effect'

export type ToolDefinition = {
  name: string
  title: string
  description: string
  input: Schema.Schema<unknown>
  output?: Schema.Schema<unknown>
  run: (input: unknown) => Promise<unknown>
}
export const registry: ToolDefinition[] = []
