import { cn } from '@/lib/utils'
import type { KeyframeStatus } from './subject'

export function KeyframeMark({ status }: { status: KeyframeStatus }) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-2.5 rotate-45 rounded-[2px] border-2',
        status === 'unavailable' && 'border-muted-foreground',
        status === 'add' && 'border-foreground',
        status === 'remove' && 'border-keyframe bg-keyframe'
      )}
    />
  )
}
