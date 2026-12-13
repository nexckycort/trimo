import {
  type FeedbackState,
  type SubmissionResult,
  useBugReport,
  useFeatureRequest,
} from '@nexckycort/nexo/react'
import { type FormEvent, useId, useState } from 'react'
import CheckIcon from '~icons/material-symbols/check-circle'
import { Button } from '@/components/ui/button'
import {
  DialogClose,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { strings } from '@/i18n/strings'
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

export function FeatureRequestForm() {
  return <FeedbackForm text={copy.idea} submission={useFeatureRequest()} />
}

export function BugReportForm() {
  return <FeedbackForm text={copy.bug} submission={useBugReport()} />
}

function FeedbackForm({
  text,
  submission,
}: {
  text: typeof copy.idea
  submission: Submission
}) {
  const ids = { message: useId(), email: useId(), emailError: useId() }
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const payload = feedbackPayload({ message, email })
  const emailValid = emailLooksValid(email)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!payload) return
    void submission.send(payload)
  }

  if (submission.state === 'sent' || submission.state === 'queued')
    return (
      <FeedbackDone
        title={text.title}
        detail={submission.state === 'queued' ? copy.queued : copy.sent}
      />
    )

  return (
    <form onSubmit={submit} className='grid gap-4'>
      <div className='grid gap-1.5'>
        <DialogTitle>{text.title}</DialogTitle>
        <DialogDescription>{text.intro}</DialogDescription>
      </div>
      <label htmlFor={ids.message} className='grid gap-1.5 text-sm font-medium'>
        {text.messageLabel}
        <Textarea
          id={ids.message}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={text.placeholder}
          maxLength={4000}
          autoFocus
          required
        />
      </label>
      <label htmlFor={ids.email} className='grid gap-1.5 text-sm font-medium'>
        {copy.emailLabel}
        <Input
          id={ids.email}
          type='email'
          autoComplete='email'
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={copy.emailPlaceholder}
          aria-invalid={!emailValid}
          aria-describedby={emailValid ? undefined : ids.emailError}
        />
        {emailValid ? null : (
          <span
            id={ids.emailError}
            className='text-xs font-normal text-destructive'
          >
            {copy.invalidEmail}
          </span>
        )}
      </label>
      {submission.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {copy.failed}
        </p>
      ) : null}
      <Button type='submit' disabled={!payload || submission.isSending}>
        {SEND_LABEL[submission.state]}
      </Button>
    </form>
  )
}

const SEND_LABEL: Record<FeedbackState, string> = {
  idle: copy.send,
  sending: copy.sending,
  sent: copy.send,
  queued: copy.send,
  error: copy.retry,
}

function FeedbackDone({ title, detail }: { title: string; detail: string }) {
  return (
    <div className='grid justify-items-center gap-3 py-4 text-center'>
      <CheckIcon className='size-12 text-primary' />
      <DialogTitle>{copy.thanks}</DialogTitle>
      <DialogDescription>
        <span className='sr-only'>{title}. </span>
        {detail}
      </DialogDescription>
      <DialogClose asChild>
        <Button className='mt-2 w-full'>{strings.common.close}</Button>
      </DialogClose>
    </div>
  )
}
