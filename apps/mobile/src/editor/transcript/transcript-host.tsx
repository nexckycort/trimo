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
import { useTool } from '../tools/tool-context'
import {
  applyTranscriptCut,
  cancelTranscript,
  resetTranscript,
  setTranscriptReview,
  useTranscript,
} from './transcript-store'
import { useCutPlan } from './use-cut-plan'

export function TranscriptHost() {
  const review = useTranscript((state) => state.review)
  useEffect(
    () => () => {
      cancelTranscript()
      resetTranscript()
    },
    []
  )
  return (
    <AlertDialog open={review} onOpenChange={setTranscriptReview}>
      <AlertDialogContent>
        {review ? <ReviewContent /> : null}
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ReviewContent() {
  const tool = useTool()
  const cut = useCutPlan()
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{strings.transcript.confirm}</AlertDialogTitle>
        <AlertDialogDescription>
          {`${cut?.summary ?? ''} ${strings.transcript.confirmHint}`.trim()}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </AlertDialogCancel>
        <AlertDialogAction
          disabled={!cut?.ready}
          onPress={() => void applyTranscriptCut(tool)}
        >
          <ButtonText>{strings.transcript.remove}</ButtonText>
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}
