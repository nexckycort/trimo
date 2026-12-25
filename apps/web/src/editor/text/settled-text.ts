import {
  blockMembers,
  type Project,
  setTextAnimation,
  setTextLoop,
} from '@trimo/core'
import type { Selection } from '../selection'

export const animatedTextId = (
  project: Project,
  selection: Selection | null
) =>
  selection?.scope === 'text' && settledText(project, selection.id) !== project
    ? selection.id
    : null

export const settledText = (project: Project, textId: string | null) =>
  blockMembers(project.texts, textId).reduce(
    (next, member) =>
      setTextLoop(
        setTextAnimation(
          setTextAnimation(next, member.id, 'in', { kind: 'none' }),
          member.id,
          'out',
          { kind: 'none' }
        ),
        member.id,
        { kind: 'none' }
      ),
    project
  )
