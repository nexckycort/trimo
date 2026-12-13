import DashboardCustomizeIcon from '~icons/material-symbols/dashboard-customize-outline'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { editorStore } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { saveTemplateFrom } from './templates-store'

export function SaveTemplateButton() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          aria-label={strings.templates.saveAsTemplate}
          onClick={() =>
            void saveTemplateFrom(editorStore.state.history.present)
          }
        >
          <DashboardCustomizeIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{strings.templates.saveAsTemplate}</TooltipContent>
    </Tooltip>
  )
}
