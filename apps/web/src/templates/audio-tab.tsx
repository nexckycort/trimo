import {
  audioFits,
  audioSlots,
  type AudioSlot,
  fillAudioSlot,
  formatSlotDuration,
  isOriginalAudio,
  restoreAudioSlot,
  type Template,
} from '@trimo/core'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { edit, editorStore, useProject } from '@/editor/editor-store'
import { pausePlayback, seekPlayback } from '@/editor/playback'
import { strings } from '@/i18n/strings'
import { copyMedia, pickFiles } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'

export function AudioTab({ template }: { template: Template | null }) {
  const project = useProject()
  const slots = audioSlots(project)

  if (slots.length === 0)
    return (
      <p className='text-center text-sm text-muted-foreground'>
        {strings.templates.noMusic}
      </p>
    )
  return (
    <ul className='flex flex-col gap-2'>
      {slots.map((slot, index) => (
        <li key={slot.audioClipId} className='flex items-center gap-2'>
          <span className='flex-1 truncate text-sm'>
            {`${strings.templates.music(index + 1)} · ${formatSlotDuration(slot.durationUs)}`}
          </span>
          {template && (
            <Button
              variant='ghost'
              size='sm'
              disabled={isOriginalAudio(project, template, slot.audioClipId)}
              onClick={() =>
                edit((current) =>
                  restoreAudioSlot(current, template, slot.audioClipId)
                )
              }
            >
              {strings.templates.original}
            </Button>
          )}
          <Button
            variant='secondary'
            size='sm'
            aria-label={`${strings.templates.replaceMusic} · ${strings.templates.music(index + 1)}`}
            onClick={() => void replace(slot)}
          >
            {strings.templates.replaceMusic}
          </Button>
        </li>
      ))}
    </ul>
  )
}

const replace = async (slot: AudioSlot) => {
  pausePlayback()
  const [asset] = await copyMedia(
    await pickFiles({ multiple: false, accept: 'audio/*' }),
    'audio'
  )
  if (!asset) return
  if (!audioFits(editorStore.state.history.present, slot.audioClipId, asset)) {
    await removeFile(asset.uri)
    toast.error(
      strings.templates.musicTooShort(formatSlotDuration(slot.durationUs))
    )
    return
  }
  edit((current) => fillAudioSlot(current, slot.audioClipId, asset))
  seekPlayback(slot.startUs)
}
