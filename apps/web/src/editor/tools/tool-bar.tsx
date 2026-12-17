import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { goBack } from './press-tool'
import { toolsIn } from './registry'
import { ToolButton } from './tool-button'
import { ToolHotkeys } from './tool-hotkeys'
import { useBarScope } from './tool-store'

export function ToolBar() {
  const scope = useBarScope()

  return (
    <section
      aria-label={strings.web.tools}
      className='flex h-full flex-col bg-card'
    >
      <ToolHotkeys scope={scope} />
      <div className='flex h-10 shrink-0 items-center gap-1 border-b px-2'>
        {scope === 'root' ? null : (
          <Button
            variant='ghost'
            size='sm'
            aria-keyshortcuts='Escape'
            onClick={goBack}
          >
            <ArrowBackIcon />
            {strings.common.back}
          </Button>
        )}
        <h2 className='px-1 text-xs font-medium text-muted-foreground'>
          {strings.web.tools}
        </h2>
      </div>
      <div
        key={scope}
        role='group'
        aria-label={strings.web.tools}
        className='grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] content-start gap-1 overflow-y-auto p-2'
      >
        {toolsIn(scope).map((tool) => (
          <ToolButton key={tool.id} tool={tool} />
        ))}
      </div>
    </section>
  )
}
