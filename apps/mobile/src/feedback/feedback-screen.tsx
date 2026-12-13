import {
  type FeedbackState,
  type SubmissionResult,
  useBugReport,
  useFeatureRequest,
} from '@nexckycort/nexo/react'
import { Spacing } from '@trimo/theme'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { type ReactNode, useState } from 'react'
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, ButtonText } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { strings } from '@/i18n/strings'
import { nexo } from '@/lib/nexo'
import { readable } from '@/shell/layout'
import { createStyles, useColors } from '@/theme/use-theme'
import { emailLooksValid, feedbackPayload } from './feedback-form'

const copy = strings.feedback

type Submission = {
  send: (payload: {
    message: string
    email?: string
  }) => Promise<SubmissionResult>
  state: FeedbackState
  isSending: boolean
}

export function FeedbackScreen() {
  const params = useLocalSearchParams<{ kind?: string }>()
  if (!nexo.enabled) return null
  return params.kind === 'bug' ? <BugReportForm /> : <FeatureRequestForm />
}

function FeatureRequestForm() {
  return <FeedbackForm text={copy.idea} submission={useFeatureRequest()} />
}

function BugReportForm() {
  return <FeedbackForm text={copy.bug} submission={useBugReport()} />
}

function FeedbackForm({
  text,
  submission,
}: {
  text: typeof copy.idea
  submission: Submission
}) {
  const styles = useStyles()
  const { send } = submission
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const payload = feedbackPayload({ message, email })
  const submit = () => {
    if (!payload) return
    void send(payload).then((result) => {
      if (!result.ok) return
      setMessage('')
      setEmail('')
    })
  }

  if (submission.state === 'sent' || submission.state === 'queued')
    return (
      <FeedbackFrame title={text.title}>
        <FeedbackDone
          detail={submission.state === 'queued' ? copy.queued : copy.sent}
        />
      </FeedbackFrame>
    )

  return (
    <FeedbackFrame title={text.title}>
      <KeyboardAvoidingView behavior='padding' style={styles.fill}>
        <ScrollView
          keyboardShouldPersistTaps='handled'
          contentContainerStyle={styles.form}
        >
          <Text style={styles.intro}>{text.intro}</Text>
          <View style={styles.field}>
            <Label>{text.messageLabel}</Label>
            <Input
              testID='feedback-message'
              accessibilityLabel={text.messageLabel}
              value={message}
              onChangeText={setMessage}
              placeholder={text.placeholder}
              multiline
              textAlignVertical='top'
              maxLength={4000}
              style={styles.message}
            />
          </View>
          <View style={styles.field}>
            <Label>{copy.emailLabel}</Label>
            <Input
              testID='feedback-email'
              accessibilityLabel={copy.emailLabel}
              value={email}
              onChangeText={setEmail}
              placeholder={copy.emailPlaceholder}
              keyboardType='email-address'
              autoCapitalize='none'
              autoCorrect={false}
              autoComplete='email'
              textContentType='emailAddress'
            />
            {emailLooksValid(email) ? null : (
              <Text style={styles.error}>{copy.invalidEmail}</Text>
            )}
          </View>
          {submission.state === 'error' ? (
            <Text accessibilityLiveRegion='polite' style={styles.error}>
              {copy.failed}
            </Text>
          ) : null}
          <Button
            testID='feedback-send'
            disabled={!payload || submission.isSending}
            onPress={submit}
          >
            <ButtonText>{SEND_LABEL[submission.state]}</ButtonText>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </FeedbackFrame>
  )
}

const SEND_LABEL: Record<FeedbackState, string> = {
  idle: copy.send,
  sending: copy.sending,
  sent: copy.send,
  queued: copy.send,
  error: copy.retry,
}

function FeedbackFrame({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const styles = useStyles()
  const colors = useColors()
  const { back } = useRouter()
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole='header' style={styles.title}>
          {title}
        </Text>
        <Pressable
          testID='feedback-close'
          accessibilityRole='button'
          accessibilityLabel={strings.common.close}
          onPress={() => back()}
          hitSlop={12}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={18}
            tintColor={colors.mutedForeground}
          />
        </Pressable>
      </View>
      {children}
    </SafeAreaView>
  )
}

function FeedbackDone({ detail }: { detail: string }) {
  const styles = useStyles()
  const colors = useColors()
  const { back } = useRouter()
  return (
    <View style={styles.done}>
      <SymbolView
        name={{
          ios: 'checkmark.circle.fill',
          android: 'check_circle',
          web: 'check_circle',
        }}
        size={48}
        tintColor={colors.primary}
      />
      <Text accessibilityLiveRegion='polite' style={styles.thanks}>
        {copy.thanks}
      </Text>
      <Text style={styles.intro}>{detail}</Text>
      <Button
        testID='feedback-done'
        onPress={() => back()}
        style={styles.doneButton}
      >
        <ButtonText>{strings.common.close}</ButtonText>
      </Button>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  header: {
    ...readable,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  title: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  form: {
    ...readable,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  intro: { color: colors.mutedForeground, fontSize: 15 },
  field: { gap: Spacing.sm },
  message: { minHeight: 160 },
  error: { color: colors.destructive, fontSize: 13 },
  done: {
    ...readable,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  thanks: { color: colors.foreground, fontSize: 22, fontWeight: '700' },
  doneButton: { alignSelf: 'stretch', marginTop: Spacing.md },
}))
