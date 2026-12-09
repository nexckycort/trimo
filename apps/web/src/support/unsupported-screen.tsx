import BrowserIcon from '~icons/material-symbols/browser-updated'
import ErrorIcon from '~icons/material-symbols/error-outline'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { strings } from '@/i18n/strings'
import type { UnsupportedReason } from './unsupported-reason'

const SCREENS = {
  browser: {
    Icon: BrowserIcon,
    title: strings.web.unsupportedTitle,
    body: strings.web.unsupportedBody,
  },
  isolation: {
    Icon: ErrorIcon,
    title: strings.web.isolationTitle,
    body: strings.web.isolationBody,
  },
  gpu: {
    Icon: ErrorIcon,
    title: strings.web.gpuTitle,
    body: strings.web.gpuBody,
  },
}

export function UnsupportedScreen({ reason }: { reason: UnsupportedReason }) {
  const screen = SCREENS[reason]
  return (
    <main className='flex min-h-dvh'>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <screen.Icon />
          </EmptyMedia>
          <EmptyTitle>{screen.title}</EmptyTitle>
          <EmptyDescription>{screen.body}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  )
}
