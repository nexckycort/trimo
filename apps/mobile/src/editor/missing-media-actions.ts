import { layoutClips, type MediaUser } from '@trimo/core'
import { TOOLS } from './tools/registry'
import { getToolState } from './tools/tool-store'
import type { ToolContextValue } from './tools/types'

export const showMissing = async (
  missing: MediaUser,
  context: ToolContextValue
) => {
  if (context.playing.get()) await context.pause()
  const project = getToolState().project
  const items = {
    clip: layoutClips(project.clips),
    overlay: project.overlays,
    audio: project.audioClips,
  }[missing.scope]
  context.seek(items.find((item) => item.id === missing.id)?.startUs ?? 0)
  context.select({ scope: missing.scope, id: missing.id })
}

export const replaceMissing = async (
  missing: MediaUser,
  context: ToolContextValue
) => {
  await showMissing(missing, context)
  const tool = TOOLS.find(
    (candidate) => candidate.id === `${missing.scope}.replace`
  )
  if (tool && 'onPress' in tool)
    await tool.onPress({ ...context, ...getToolState() })
}
