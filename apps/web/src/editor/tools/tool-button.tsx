import { useFormatForAria, useFormatForDisplay } from '@tanstack/react-hotkeys'
import { useSelector } from '@tanstack/react-store'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { HOTKEY_LABEL } from '../hotkeys'
import { pressTool } from './press-tool'
import { isToolEnabled, isToolVisible } from './scope'
import { useToolState } from './tool-hooks'
import { toolStore } from './tool-store'
import type { Tool } from './types'

export function ToolButton({ tool }: { tool: Tool }) {
  const visible = useToolState((state) => isToolVisible(tool, state))
  if (!visible) return null
  return <VisibleToolButton tool={tool} />
}

function VisibleToolButton({ tool }: { tool: Tool }) {
  const enabled = useToolState((state) => isToolEnabled(tool, state))
  const open = useSelector(toolStore, (state) => state.panelId === tool.id)
  const formatForDisplay = useFormatForDisplay()
  const formatForAria = useFormatForAria()
  const keys = tool.shortcut?.[0]
  const tip = keys
    ? strings.webTools.shortcut(formatForDisplay(keys, HOTKEY_LABEL))
    : ''
  const button = (
    <Button
      variant='ghost'
      aria-disabled={!enabled}
      aria-pressed={'panel' in tool ? open : undefined}
      aria-keyshortcuts={tool.shortcut
        ?.map((key) => formatForAria(key))
        .join(' ')}
      onClick={() => pressTool(tool)}
      className={cn(
        'h-auto flex-col gap-1 px-1 py-2 text-xs font-normal [&_svg:not([class*=size-])]:size-6',
        'aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-pressed:bg-accent aria-pressed:text-accent-foreground',
        tool.tone === 'destructive' && 'text-destructive'
      )}
    >
      <tool.icon aria-hidden />
      {tool.label}
    </Button>
  )
  if (!tip) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side='bottom'>{tip}</TooltipContent>
    </Tooltip>
  )
}
