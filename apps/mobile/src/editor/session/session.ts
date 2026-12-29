import { type Project, projectEndUs } from '@trimo/core'
import { Option, Schema } from 'effect'
import { type Selection, selectionIds, selectionOf } from '../selection'
import {
  clamp,
  DEFAULT_PX_PER_SECOND,
  MAX_PX_PER_SECOND,
  MIN_PX_PER_SECOND,
} from '../timeline/geometry'
import type { MenuScope, Tool, ToolScope } from '../tools/types'

const Session = Schema.Struct({
  version: Schema.Literal(1),
  playheadUs: Schema.Finite,
  pxPerSecond: Schema.Finite,
  selection: Schema.NullOr(
    Schema.Struct({
      scope: Schema.Literals([
        'clip',
        'audio',
        'text',
        'overlay',
        'transition',
        'filter',
      ]),
      id: Schema.String,
    })
  ),
  menu: Schema.NullOr(Schema.String),
  panelId: Schema.NullOr(Schema.String),
})
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Session))

export type EditorView = {
  playheadUs: number
  pxPerSecond: number
  selection: Selection | null
  menu: MenuScope | null
  panelId: string | null
}

export const FRESH_VIEW: EditorView = {
  playheadUs: 0,
  pxPerSecond: DEFAULT_PX_PER_SECOND,
  selection: null,
  menu: null,
  panelId: null,
}

export const encodeSession = (view: EditorView) =>
  JSON.stringify({ version: 1, ...view })

export const restoreSession = (
  json: string | null,
  project: Project,
  tools: readonly Tool[]
): EditorView => {
  if (json === null) return FRESH_VIEW
  const saved = Option.getOrNull(decode(json))
  if (!saved) return FRESH_VIEW
  const selection = selectionOf(project, selectionIds(saved.selection))
  const menu =
    tools.flatMap((tool) =>
      'menu' in tool && tool.menu === saved.menu ? [tool.menu] : []
    )[0] ?? null
  const scope: ToolScope = selection?.scope ?? menu ?? 'root'
  const panel = tools.find(
    (tool) =>
      tool.id === saved.panelId &&
      'panel' in tool &&
      tool.scope === scope &&
      (tool.isEnabled?.({ project, selection }) ?? true)
  )
  return {
    playheadUs: clamp(Math.round(saved.playheadUs), 0, projectEndUs(project)),
    pxPerSecond: clamp(saved.pxPerSecond, MIN_PX_PER_SECOND, MAX_PX_PER_SECOND),
    selection,
    menu,
    panelId: panel?.id ?? null,
  }
}
