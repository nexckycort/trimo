import { useEffect } from 'react'
import { Linking, Platform } from 'react-native'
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
import {
  cancelCaptions,
  downloadSpeechLocale,
  useCaptions,
} from './captions-store'

export function CaptionsHost() {
  const problem = useCaptions((state) => state.problem)
  const open = useCaptions((state) => state.problemOpen)
  useEffect(() => cancelCaptions, [])
  return (
    <AlertDialog
      open={open}
      onOpenChange={(problemOpen) => useCaptions.setState({ problemOpen })}
    >
      <AlertDialogContent>
        {problem === 'timelineChanged' ? (
          <Notice
            title={strings.captions.title}
            description={strings.captions.timelineChanged}
          />
        ) : null}
        {problem === 'permission' ? <PermissionProblem /> : null}
        {problem === 'language' ? <LanguageProblem /> : null}
        {problem === 'unavailable' ||
        problem === 'noSpeech' ||
        problem === 'failed' ? (
          <Notice
            title={strings.captions.problems[problem].title}
            description={strings.captions.problems[problem].description}
          />
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  )
}

function PermissionProblem() {
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {strings.captions.problems.permission.title}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {strings.captions.problems.permission.description}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </AlertDialogCancel>
        <AlertDialogAction onPress={() => void Linking.openSettings()}>
          <ButtonText>{strings.captions.problems.permission.action}</ButtonText>
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}

function LanguageProblem() {
  const locale = useCaptions((state) => state.locale)
  if (Platform.OS !== 'android' || !locale)
    return (
      <Notice
        title={strings.captions.problems.language.title}
        description={strings.captions.problems.language.ios}
      />
    )
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {strings.captions.problems.language.title}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {strings.captions.problems.language.android}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </AlertDialogCancel>
        <AlertDialogAction onPress={() => void downloadSpeechLocale(locale)}>
          <ButtonText>{strings.captions.problems.language.action}</ButtonText>
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}

function Notice({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogAction>
          <ButtonText>{strings.common.done}</ButtonText>
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}
