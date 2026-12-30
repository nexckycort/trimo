import { VOICE_FILTERS, setVoiceFilter, type VoiceFilter } from '@trimo/core'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useSelectedClip } from '../tools/tool-hooks'
import { useSelectedAudio } from './selection'

const options = [undefined, ...VOICE_FILTERS]

export function ClipVoicePanel() {
  const clip = useSelectedClip()
  return clip ? <VoicePanel scope='clip' clip={clip} /> : null
}

export function AudioVoicePanel() {
  const clip = useSelectedAudio()
  return clip ? <VoicePanel scope='audio' clip={clip} /> : null
}

function VoicePanel({
  scope,
  clip,
}: {
  scope: 'clip' | 'audio'
  clip: { id: string; voiceFilter?: VoiceFilter }
}) {
  return (
    <div className='grid grid-cols-2 gap-2'>
      {options.map((filter) => {
        const key = filter ?? 'original'
        const selected = clip.voiceFilter === filter
        const label = strings.audio.voiceFilter[key]
        return (
          <Button
            key={key}
            variant={selected ? 'default' : 'secondary'}
            aria-pressed={selected}
            className='h-auto min-h-12 whitespace-normal px-2'
            onClick={() =>
              edit((project) => setVoiceFilter(project, scope, clip.id, filter))
            }
          >
            {label}
          </Button>
        )
      })}
    </div>
  )
}
