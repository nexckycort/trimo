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

export function DeleteDialog({
  open,
  onOpenChange,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDelete: () => void
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{strings.projects.deleteTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {strings.projects.deleteMessage}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </AlertDialogCancel>
          <AlertDialogAction variant='destructive' onPress={onDelete}>
            <ButtonText>{strings.common.delete}</ButtonText>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
