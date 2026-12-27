import type { Asset, Project } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { pickOneMedia } from '@/lib/media-import'
import type { Tool, ToolPressContext } from './types'

export const deleteTool = (
  scope: 'audio' | 'filter' | 'overlay' | 'text',
  order: number,
  remove: (project: Project, id: string) => Project
): Tool => ({
  id: `${scope}.delete`,
  label: strings.common.delete,
  symbol: { ios: 'trash', android: 'delete', web: 'delete' },
  scope,
  order,
  tone: 'destructive',
  onPress: (context) => {
    const id = context.selection?.id
    if (!id) return
    context.edit((current) => remove(current, id))
    context.select(null)
  },
})

export const replaceMedia =
  (change: (project: Project, id: string, asset: Asset) => Project) =>
  async (context: ToolPressContext) => {
    const id = context.selection?.id
    if (!id) return
    await context.pause()
    const asset = await pickOneMedia()
    if (!asset) return
    if (change(context.project, id, asset) === context.project) {
      void deleteMediaFiles([asset])
      return
    }
    context.edit((current) => change(current, id, asset))
  }
