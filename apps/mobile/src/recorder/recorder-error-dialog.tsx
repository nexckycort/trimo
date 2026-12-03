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
import { useRecorder, useRecorderActions } from './recorder-context'
import type { RecorderError } from './recorder-store'

export function RecorderErrorDialog() {
  const message = useRecorder((state) => MESSAGES[state.error])
  const open = useRecorder((state) => state.errorOpen)
  const actions = useRecorderActions()
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.dismissError()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{message.title}</AlertDialogTitle>
          <AlertDialogDescription>{message.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction>
            <ButtonText>{strings.common.close}</ButtonText>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const MESSAGES: Record<RecorderError, { title: string; body: string }> = {
  record: {
    title: strings.recorder.recordFailed,
    body: strings.recorder.recordFailedBody,
  },
  save: {
    title: strings.recorder.saveFailed,
    body: strings.recorder.saveFailedBody,
  },
  camera: {
    title: strings.recorder.cameraFailed,
    body: strings.recorder.cameraFailedBody,
  },
}
