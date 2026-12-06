import { audioTools } from '../audio/tools'
import { clipTools } from '../clip/tools'
import { filterTools } from '../filters/tools'
import { lookTools } from '../look/tools'
import { overlayTools } from '../overlay/tools'
import { stickerTools } from '../stickers/tools'
import { timingTools } from '../timing/tools'
import { transitionTools } from '../transitions/tools'
import type { Tool, ToolScope } from './types'

export const TOOLS: readonly Tool[] = [
  ...audioTools,
  ...clipTools,
  ...filterTools,
  ...lookTools,
  ...overlayTools,
  ...stickerTools,
  ...timingTools,
  ...transitionTools,
].sort((a, b) => a.order - b.order)

export const toolsIn = (scope: ToolScope) =>
  TOOLS.filter((tool) => tool.scope === scope)

export const panelTool = (id: string | null) => {
  const tool = TOOLS.find((candidate) => candidate.id === id)
  return tool && 'panel' in tool ? tool : undefined
}
