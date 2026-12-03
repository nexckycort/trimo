import { type ComponentProps, createContext, type ReactNode, use } from 'react'
import { Button } from './button'
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSurface,
  DialogTitle,
} from './dialog'

type AlertDialogContextValue = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const AlertDialogContext = createContext<AlertDialogContextValue | null>(null)

export function AlertDialog({
  open,
  onOpenChange,
  children,
}: AlertDialogContextValue & { children: ReactNode }) {
  return (
    <AlertDialogContext value={{ open, onOpenChange }}>
      {children}
    </AlertDialogContext>
  )
}

function useAlertDialog() {
  const alertDialog = use(AlertDialogContext)
  if (!alertDialog)
    throw new Error('AlertDialog parts must be rendered inside AlertDialog')
  return alertDialog
}

export function AlertDialogContent({ children }: { children: ReactNode }) {
  const alertDialog = useAlertDialog()
  const { open, onOpenChange } = alertDialog
  return (
    <DialogSurface
      open={open}
      accessibilityRole='alert'
      onRequestClose={() => onOpenChange(false)}
    >
      <AlertDialogContext value={alertDialog}>{children}</AlertDialogContext>
    </DialogSurface>
  )
}

export const AlertDialogHeader = DialogHeader
export const AlertDialogTitle = DialogTitle
export const AlertDialogDescription = DialogDescription
export const AlertDialogFooter = DialogFooter

type AlertDialogButtonProps = Omit<ComponentProps<typeof Button>, 'onPress'> & {
  onPress?: () => void
}

export function AlertDialogAction({
  onPress,
  ...props
}: AlertDialogButtonProps) {
  const { onOpenChange } = useAlertDialog()
  return (
    <Button
      {...props}
      onPress={() => {
        onOpenChange(false)
        onPress?.()
      }}
    />
  )
}

export function AlertDialogCancel({
  variant = 'outline',
  ...props
}: AlertDialogButtonProps) {
  return <AlertDialogAction {...props} variant={variant} />
}
