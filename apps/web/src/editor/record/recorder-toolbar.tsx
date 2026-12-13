import { nextCountdown, otherQuality } from '@trimo/core'
import GridOffIcon from '~icons/material-symbols/grid-off'
import GridOnIcon from '~icons/material-symbols/grid-on'
import SubjectIcon from '~icons/material-symbols/subject'
import TimerOffIcon from '~icons/material-symbols/timer-off'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import {
  updatePrompter,
  updateRecorderSettings,
  useRecorderSettings,
} from './recorder-settings'

const copy = strings.recorder

export function RecorderToolbar({ locked }: { locked: boolean }) {
  const settings = useRecorderSettings()
  return (
    <div
      role='toolbar'
      aria-label={strings.webRecorder.cameraTools}
      className='flex items-center justify-center gap-1'
    >
      <Button
        variant='ghost'
        size={settings.timer === 0 ? 'icon' : 'sm'}
        disabled={locked}
        aria-label={
          settings.timer === 0 ? copy.timerOff : copy.timer(settings.timer)
        }
        onClick={() =>
          updateRecorderSettings((current) => ({
            ...current,
            timer: nextCountdown(current.timer),
          }))
        }
      >
        {settings.timer === 0 ? (
          <TimerOffIcon />
        ) : (
          copy.timerShort(settings.timer)
        )}
      </Button>
      <Button
        variant='ghost'
        size='icon'
        aria-label={settings.grid ? copy.gridOff : copy.gridOn}
        onClick={() =>
          updateRecorderSettings((current) => ({
            ...current,
            grid: !current.grid,
          }))
        }
      >
        {settings.grid ? <GridOnIcon /> : <GridOffIcon />}
      </Button>
      <Button
        variant='ghost'
        size='sm'
        disabled={locked}
        aria-label={copy.quality(settings.quality)}
        onClick={() =>
          updateRecorderSettings((current) => ({
            ...current,
            quality: otherQuality(current.quality),
          }))
        }
      >
        {settings.quality}
      </Button>
      <Button
        variant={settings.prompter.visible ? 'secondary' : 'ghost'}
        size='icon'
        aria-label={
          settings.prompter.visible
            ? copy.hideTeleprompter
            : copy.showTeleprompter
        }
        onClick={() => updatePrompter({ visible: !settings.prompter.visible })}
      >
        <SubjectIcon />
      </Button>
    </div>
  )
}
