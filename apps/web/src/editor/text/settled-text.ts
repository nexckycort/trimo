import { type Project, setTextAnimation } from '@trimo/core'
import type { Selection } from '../selection'

export const animatedTextId = (
  project: Project,
  selection: Selection | null
) =>
  selection?.scope === 'text' && settledText(project, selection.id) !== project
    ? selection.id
    : null

export const settledText = (project: Project, textId: string | null) =>
  textId === null
    ? project
    : setTextAnimation(
        setTextAnimation(project, textId, 'in', { kind: 'none' }),
        textId,
        'out',
        { kind: 'none' }
      )
