import type { ReactNode } from 'react'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'

export function ResourceMenuContent({
  title,
  first,
  last,
  onMove,
  onRemove,
  children,
}: {
  title: string
  first: boolean
  last: boolean
  onMove: (by: -1 | 1) => void
  onRemove: () => void
  children?: ReactNode
}) {
  return (
    <DropdownMenuContent align='start'>
      <DropdownMenuLabel>{title}</DropdownMenuLabel>
      {children}
      {first ? null : (
        <DropdownMenuItem onSelect={() => onMove(-1)}>
          <DropdownMenuItemIcon name={EARLIER_ICON} />
          <DropdownMenuItemText>
            {strings.brand.moveEarlier}
          </DropdownMenuItemText>
        </DropdownMenuItem>
      )}
      {last ? null : (
        <DropdownMenuItem onSelect={() => onMove(1)}>
          <DropdownMenuItemIcon name={LATER_ICON} />
          <DropdownMenuItemText>{strings.brand.moveLater}</DropdownMenuItemText>
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem variant='destructive' onSelect={onRemove}>
        <DropdownMenuItemIcon name={REMOVE_ICON} />
        <DropdownMenuItemText>{strings.brand.remove}</DropdownMenuItemText>
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}

const EARLIER_ICON = {
  ios: 'arrow.left',
  android: 'arrow_back',
  web: 'arrow_back',
} as const
const LATER_ICON = {
  ios: 'arrow.right',
  android: 'arrow_forward',
  web: 'arrow_forward',
} as const
const REMOVE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const
