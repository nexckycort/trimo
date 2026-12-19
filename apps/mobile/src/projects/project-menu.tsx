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
  onDuplicate,
  onShare,
  onSendToPc,
  onSaveAsTemplate,
  onDelete,
}: {
  name: string
  onRename: () => void
  onDuplicate: () => void
  onShare: () => void
  onSendToPc: () => void
  onSaveAsTemplate: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenuContent align='end'>
      <DropdownMenuLabel>{name}</DropdownMenuLabel>
      <DropdownMenuItem onSelect={onRename}>
        <DropdownMenuItemIcon name={RENAME_ICON} />
        <DropdownMenuItemText>{strings.projects.rename}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onDuplicate}>
        <DropdownMenuItemIcon name={DUPLICATE_ICON} />
        <DropdownMenuItemText>
          {strings.projects.duplicate}
        </DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onShare}>
        <DropdownMenuItemIcon name={SHARE_ICON} />
        <DropdownMenuItemText>{strings.projects.share}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onSendToPc}>
        <DropdownMenuItemIcon name={TRANSFER_ICON} />
        <DropdownMenuItemText>{strings.transfer.sendToPc}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onSaveAsTemplate}>
        <DropdownMenuItemIcon name={TEMPLATE_ICON} />
        <DropdownMenuItemText>
          {strings.templates.saveAsTemplate}
        </DropdownMenuItemText>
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
const DUPLICATE_ICON = {
  ios: 'plus.square.on.square',
  android: 'content_copy',
  web: 'content_copy',
} as const
const SHARE_ICON = {
  ios: 'square.and.arrow.up',
  android: 'share',
  web: 'share',
} as const
const TRANSFER_ICON = { ios: 'wifi', android: 'wifi', web: 'wifi' } as const
const TEMPLATE_ICON = {
  ios: 'rectangle.stack.badge.plus',
  android: 'dashboard_customize',
  web: 'dashboard_customize',
} as const
const DELETE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const
