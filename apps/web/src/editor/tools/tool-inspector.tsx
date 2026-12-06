import { useSelector } from '@tanstack/react-store'
import CloseIcon from '~icons/material-symbols/close'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { panelTool } from './registry'
import { isToolEnabled } from './scope'
import { useToolState } from './tool-hooks'
import { closePanel, toolStore } from './tool-store'

export function ToolInspector() {
  const tool = panelTool(useSelector(toolStore, (state) => state.panelId))
  const enabled = useToolState((state) =>
    tool ? isToolEnabled(tool, state) : false
  )
  return (
    <aside
      aria-label={strings.webTools.inspector}
      className='flex h-full flex-col bg-card'
    >
      {tool && enabled ? (
        <>
          <div className='flex h-10 shrink-0 items-center justify-between gap-2 border-b pr-1 pl-3'>
            <h2 className='truncate text-sm font-medium'>{tool.label}</h2>
            <Button
              variant='ghost'
              size='icon'
              aria-label={strings.common.close}
              aria-keyshortcuts='Escape'
              onClick={closePanel}
              className='size-8'
            >
              <CloseIcon />
            </Button>
          </div>
          <div className='overflow-y-auto p-4'>
            <tool.panel />
          </div>
        </>
      ) : (
        <p className='m-auto max-w-56 p-4 text-center text-sm text-muted-foreground'>
          {strings.webTools.inspectorEmpty}
        </p>
      )}
    </aside>
  )
}
