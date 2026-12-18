import { useEffect } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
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
      <AlertDialog
        open
        onOpenChange={() => useStoryboard.setState({ removing: null })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{labels.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{labels.deleteBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <ButtonText>{strings.common.cancel}</ButtonText>
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onPress={() => {
                const board = useStoryboard.getState().board
                if (board !== 'loading' && board._tag === 'Ok')
                  commitShots(
                    board.shots.filter((shot) => shot.id !== removing.id)
                  )
              }}
            >
              <ButtonText>{strings.common.delete}</ButtonText>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )
  if (resetting)
    return (
      <AlertDialog
        open
        onOpenChange={() => useStoryboard.setState({ resetting: false })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{labels.resetTitle}</AlertDialogTitle>
            <AlertDialogDescription>{labels.resetBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <ButtonText>{strings.common.cancel}</ButtonText>
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onPress={() => commitShots([])}
            >
              <ButtonText>{labels.reset}</ButtonText>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )
  return null
}
