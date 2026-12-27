import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import type { ProjectRow, ProjectActions } from './project-list'
export function ProjectMenu({
  project,
  actions,
}: {
  project: ProjectRow
  actions: ProjectActions
}) {
  return (
    <DropdownMenuContent align='end'>
      <DropdownMenuLabel>{project.name}</DropdownMenuLabel>
      <DropdownMenuItem
        onSelect={() => actions.rename(project.id, project.name)}
      >
        <DropdownMenuItemIcon name={RENAME_ICON} />
        <DropdownMenuItemText>{strings.projects.rename}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => actions.duplicate(project.id, project.name)}
      >
        <DropdownMenuItemIcon name={DUPLICATE_ICON} />
        <DropdownMenuItemText>
          {strings.projects.duplicate}
        </DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => actions.share(project.id)}>
        <DropdownMenuItemIcon name={SHARE_ICON} />
        <DropdownMenuItemText>{strings.projects.share}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => actions.sendToPc(project.id)}>
        <DropdownMenuItemIcon name={TRANSFER_ICON} />
        <DropdownMenuItemText>{strings.transfer.sendToPc}</DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => actions.saveAsTemplate(project.id)}>
        <DropdownMenuItemIcon name={TEMPLATE_ICON} />
        <DropdownMenuItemText>
          {strings.templates.saveAsTemplate}
        </DropdownMenuItemText>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant='destructive'
        onSelect={() => actions.remove(project.id)}
      >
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
