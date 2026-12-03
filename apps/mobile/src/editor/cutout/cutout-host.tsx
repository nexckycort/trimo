import { useEffect } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { cancelAllCutouts, useCutouts } from './cutout-store'

export function CutoutHost() {
  const problem = useCutouts((state) => state.problem)
  const open = useCutouts((state) => state.problemOpen)
  useEffect(() => cancelAllCutouts, [])
  return (
    <AlertDialog
      open={open}
      onOpenChange={(problemOpen) => useCutouts.setState({ problemOpen })}
    >
      <AlertDialogContent>
        {problem ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {strings.cutout.problems[problem].title}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {strings.cutout.problems[problem].description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction>
                <ButtonText>{strings.common.done}</ButtonText>
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  )
}
