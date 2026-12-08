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
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { strings } from '@/i18n/strings'

export function PendingStabilizationDialog({
  count,
  onCancel,
  onExportAnyway,
  onWait,
}: {
  count: number
  onCancel: () => void
  onExportAnyway: () => void
  onWait: () => void
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{strings.stabilize.pendingTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {strings.stabilize.pendingMessage(count)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: 'outline' })}
            onClick={onExportAnyway}
          >
            {strings.stabilize.exportAnyway}
          </AlertDialogAction>
          <AlertDialogAction className={buttonVariants()} onClick={onWait}>
            {strings.stabilize.wait}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function WaitingForStabilization({
  onCancel,
}: {
  onCancel: () => void
}) {
  return (
    <>
      <p role='status' className='font-medium'>
        {strings.stabilize.waiting}
      </p>
      <div className='flex justify-end'>
        <Button variant='outline' onClick={onCancel}>
          {strings.webProjects.cancel}
        </Button>
      </div>
    </>
  )
}
