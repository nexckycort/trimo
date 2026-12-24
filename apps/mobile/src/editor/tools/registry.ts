import { audioTools } from '../audio/tools'
import { beatTools } from '../beats/tools'
import { brandTools } from '../brand/tools'
import { canvasTools } from '../canvas/tools'
import { captionTools } from '../captions/tools'
import { chapterTools } from '../chapters/tools'
import { clipTools } from '../clip/tools'
import { cutoutTools } from '../cutout/tools'
import { effectTools } from '../effects/tools'
import { filterTools } from '../filters/tools'
import { framingTools } from '../framing/tools'
import { hslTools } from '../hsl/tools'
import { keyframeTools } from '../keyframes/tools'
import { lookTools } from '../look/tools'
import { overlayTools } from '../overlay/tools'
import { recordTools } from '../record/tools'
import { roughCutTools } from '../rough-cut/tools'
import { socialTools } from '../social/tools'
import { soundTools } from '../sounds/tools'
import { stabilizeTools } from '../stabilize/tools'
import { stickerTools } from '../stickers/tools'
import { storyboardTools } from '../storyboard/tools'
import { textTools } from '../text/tools'
import { timingTools } from '../timing/tools'
import { transcriptTools } from '../transcript/tools'
import { transitionTools } from '../transitions/tools'
import { voiceOverTools } from '../voice-over/tools'
import { wordTools } from '../words/tools'
import type { Tool, ToolScope } from './types'

export const TOOLS: readonly Tool[] = [
  ...audioTools,
  ...beatTools,
  ...brandTools,
  ...canvasTools,
  ...captionTools,
  ...chapterTools,
  ...clipTools,
  ...cutoutTools,
  ...effectTools,
  ...filterTools,
  ...framingTools,
  ...hslTools,
  ...keyframeTools,
  ...lookTools,
  ...overlayTools,
  ...recordTools,
  ...roughCutTools,
  ...socialTools,
  ...soundTools,
  ...stabilizeTools,
  ...stickerTools,
  ...storyboardTools,
  ...textTools,
  ...timingTools,
  ...transcriptTools,
  ...transitionTools,
  ...voiceOverTools,
  ...wordTools,
].sort((a, b) => a.order - b.order)

export const toolsIn = (scope: ToolScope) =>
  TOOLS.filter((tool) => tool.scope === scope)

export const panelTool = (id: string | null) => {
  const tool = TOOLS.find((candidate) => candidate.id === id)
  return tool && 'panel' in tool ? tool : undefined
}
