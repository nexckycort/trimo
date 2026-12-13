import type { Project } from '@trimo/core'
import { isSelectable, type Selection } from '../selection'
import { barScope, isToolEnabled } from '../tools/scope'
import type { MenuScope, Tool } from '../tools/types'
import type { ViewSession } from './view-session'

export type RestoredUi = {
  selection: Selection | null
  menu: MenuScope | null
  panelId: string | null
}

export const restoreUi = (
  saved: Pick<ViewSession, 'selection' | 'menu' | 'panelId'>,
  project: Project,
  tools: readonly Tool[]
): RestoredUi => {
  const selection =
    saved.selection && isSelectable(project, saved.selection)
      ? saved.selection
      : null
  const menu =
    tools.flatMap((tool) =>
      'menu' in tool && tool.menu === saved.menu ? [tool.menu] : []
    )[0] ?? null
  const scope = barScope(selection?.scope ?? null, menu)
  const panel = tools.find(
    (tool) =>
      tool.id === saved.panelId &&
      'panel' in tool &&
      tool.scope === scope &&
      isToolEnabled(tool, { project, selection })
  )
  return { selection, menu, panelId: panel?.id ?? null }
}
