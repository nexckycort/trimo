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
  onShare,
  onDelete,
}: {
  name: string
  onRename: () => void
  onShare: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenuContent align='end'>
      <DropdownMenuLabel>{name}</DropdownMenuLabel>
      <DropdownMenuItem onSelect={onRename}>
        <DropdownMenuItemIcon name={RENAME_ICON} />
        <DropdownMenuItemText>{strings.projects.rename}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onShare}>
        <DropdownMenuItemIcon name={SHARE_ICON} />
        <DropdownMenuItemText>{strings.projects.share}</DropdownMenuItemText>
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
const SHARE_ICON = {
  ios: 'square.and.arrow.up',
  android: 'share',
  web: 'share',
} as const
const DELETE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const
