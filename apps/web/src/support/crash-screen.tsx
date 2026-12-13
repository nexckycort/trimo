import ErrorIcon from '~icons/material-symbols/error-outline'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { strings } from '@/i18n/strings'

const copy = strings.crash

export function CrashScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <main className='flex min-h-dvh'>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <ErrorIcon />
          </EmptyMedia>
          <EmptyTitle>{copy.title}</EmptyTitle>
          <EmptyDescription>{copy.body}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={onRetry}>{copy.retry}</Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
