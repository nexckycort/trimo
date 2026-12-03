import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'

export function ProjectMenuContent({
  name,
  onRename,
  onDelete,
}: {
  name: string
  onRename: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenuContent align='end'>
      <DropdownMenuLabel>{name}</DropdownMenuLabel>
      <DropdownMenuItem onSelect={onRename}>
        <DropdownMenuItemIcon name={RENAME_ICON} />
        <DropdownMenuItemText>{strings.projects.rename}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant='destructive' onSelect={onDelete}>
        <DropdownMenuItemIcon name={DELETE_ICON} />
        <DropdownMenuItemText>{strings.common.delete}</DropdownMenuItemText>
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}

const RENAME_ICON = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const DELETE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const
