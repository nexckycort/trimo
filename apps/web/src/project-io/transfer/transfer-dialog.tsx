import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatBytes } from '@/export/format-bytes'
import { strings } from '@/i18n/strings'

export function TransferDialogFrame({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children}
    </DialogContent>
  )
}

export function CodeEntryStep({
  hint,
  value,
  error,
  disabled,
  onChange,
  onSubmit,
}: {
  hint: string
  value: string
  error?: string
  disabled: boolean
  onChange: (value: string) => void
  onSubmit: () => void
}) {
  return (
    <form
      className='flex flex-col gap-4'
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <p className='text-sm'>{hint}</p>
      <Input
        autoComplete='off'
        autoFocus
        inputMode='text'
        aria-label={strings.transfer.codeLabel}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'transfer-code-error' : undefined}
        maxLength={19}
        placeholder='XXXX-XXXX-XXXX-XXXX'
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
      {error ? (
        <p
          id='transfer-code-error'
          role='alert'
          className='text-sm text-destructive'
        >
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type='submit' disabled={disabled || value.length < 16}>
          {strings.transfer.connect}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function ConnectingStep({ label }: { label: string }) {
  return (
    <p role='status' className='text-sm text-muted-foreground'>
      {label}
    </p>
  )
}

export function TransferProgressStep({
  bytes,
  total,
  onCancel,
}: {
  bytes: number
  total: number
  onCancel: () => void
}) {
  const percent =
    total > 0 ? Math.min(100, Math.floor((bytes / total) * 100)) : 0
  return (
    <div className='flex flex-col gap-4'>
      <div
        role='progressbar'
        aria-label={strings.transfer.progressLabel}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={bytes}
        className='h-2 overflow-hidden rounded-full bg-muted'
      >
        <div
          className='h-full bg-primary transition-[width]'
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className='text-sm tabular-nums text-muted-foreground'>
        {strings.transfer.progress(formatBytes(bytes), formatBytes(total))}
      </p>
      <DialogFooter>
        <Button variant='outline' onClick={onCancel}>
          {strings.transfer.cancel}
        </Button>
      </DialogFooter>
    </div>
  )
}

export function TransferSuccessStep({
  message,
  onClose,
}: {
  message: string
  onClose: () => void
}) {
  return (
    <div className='flex flex-col gap-4'>
      <p role='status' className='text-sm'>
        {message}
      </p>
      <DialogFooter>
        <Button onClick={onClose}>{strings.transfer.close}</Button>
      </DialogFooter>
    </div>
  )
}

export function TransferFailureStep({
  message,
  onRetry,
  onClose,
}: {
  message: string
  onRetry?: () => void
  onClose: () => void
}) {
  return (
    <div className='flex flex-col gap-4'>
      <p role='alert' className='text-sm'>
        {message}
      </p>
      <DialogFooter>
        {onRetry ? (
          <Button variant='outline' onClick={onRetry}>
            {strings.transfer.retry}
          </Button>
        ) : null}
        <Button onClick={onClose}>{strings.transfer.close}</Button>
      </DialogFooter>
    </div>
  )
}

export function DecoderWarningStep({
  files,
  onSend,
  onCancel,
}: {
  files: readonly { path: string; codec?: string | undefined }[]
  onSend: () => void
  onCancel: () => void
}) {
  const codecs = [...new Set(files.map((file) => file.codec ?? 'unknown'))]
  return (
    <div className='flex flex-col gap-4'>
      <p role='alert' className='text-sm'>
        {strings.transfer.undecodable(files.length, codecs.join(', '))}
      </p>
      <ul className='max-h-40 overflow-auto text-sm text-muted-foreground'>
        {files.map((file) => (
          <li key={file.path}>
            {file.path} · {file.codec ?? 'unknown'}
          </li>
        ))}
      </ul>
      <DialogFooter>
        <Button variant='outline' onClick={onCancel}>
          {strings.transfer.cancelSend}
        </Button>
        <Button onClick={onSend}>{strings.transfer.sendAnyway}</Button>
      </DialogFooter>
    </div>
  )
}
