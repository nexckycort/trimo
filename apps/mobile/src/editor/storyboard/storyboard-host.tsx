import { useEffect } from 'react'
import { strings } from '@/i18n/strings'
import { DeleteDialog } from '@/projects/delete-dialog'
import { ShotDialog } from './shot-dialog'
import { commitShots, resetStoryboard, useStoryboard } from './storyboard-store'

const labels = strings.storyboard

export function StoryboardHost() {
  const editing = useStoryboard((state) => state.editing)
  const removing = useStoryboard((state) => state.removing)
  const resetting = useStoryboard((state) => state.resetting)
  useEffect(() => resetStoryboard, [])

  if (editing)
    return (
      <ShotDialog
        key={editing === 'new' ? 'new' : editing.id}
        shot={editing === 'new' ? null : editing}
      />
    )
  if (removing)
    return (
      <DeleteDialog
        open
        title={labels.deleteTitle}
        message={labels.deleteBody}
        onOpenChange={() => useStoryboard.setState({ removing: null })}
        onDelete={() => {
          const board = useStoryboard.getState().board
          if (board !== 'loading' && board._tag === 'Ok')
            commitShots(board.shots.filter((shot) => shot.id !== removing.id))
        }}
      />
    )
  if (resetting)
    return (
      <DeleteDialog
        open
        title={labels.resetTitle}
        message={labels.resetBody}
        actionLabel={labels.reset}
        onOpenChange={() => useStoryboard.setState({ resetting: false })}
        onDelete={() => commitShots([])}
      />
    )
  return null
}
