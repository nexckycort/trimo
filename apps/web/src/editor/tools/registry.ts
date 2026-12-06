import { clipTools } from '../clip/tools'
import type { Tool, ToolScope } from './types'

export const TOOLS: readonly Tool[] = [...clipTools].sort(
  (a, b) => a.order - b.order
)

export const toolsIn = (scope: ToolScope) =>
  TOOLS.filter((tool) => tool.scope === scope)

export const panelTool = (id: string | null) => {
  const tool = TOOLS.find((candidate) => candidate.id === id)
  return tool && 'panel' in tool ? tool : undefined
}
