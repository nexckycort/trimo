import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'

export function ReadFailure({
  message,
  retry,
}: {
  message: string
  retry: () => void
}) {
  return (
    <div className='flex flex-col gap-3'>
      <p role='alert' className='text-sm text-destructive'>
        {message}
      </p>
      <Button size='sm' onClick={retry}>
        {strings.common.retry}
      </Button>
    </div>
  )
}
