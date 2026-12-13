import { useSelector } from '@tanstack/react-store'
import type { MediaUser } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { mediaStore } from '@/media/media-store'
import { editorStore, select } from '../editor-store'
import { missingMediaUsers } from './missing-media'

export function MissingMediaNotice() {
  const project = useSelector(editorStore, (state) => state.history.present)
  const missing = useSelector(mediaStore, (state) => state.missing)
  const first = missingMediaUsers(project, missing).at(0)
  if (!first) return null
  return (
    <button
      type='button'
      className='absolute top-2 right-2 left-2 rounded-lg bg-scrim p-2 text-center text-[13px] text-media-foreground'
      onClick={() => select({ scope: first.scope, id: first.id })}
    >
      {strings.editor.previewProblem}
      <span className='mt-0.5 block text-[11px] text-media-muted-foreground'>
        {strings.web.missingMedia(missingLabel(first))}
      </span>
    </button>
  )
}

const missingLabel = (user: MediaUser) => {
  const number = user.index + 1
  if (user.scope === 'clip') return strings.editor.missingClip(number)
  if (user.scope === 'overlay') return strings.editor.missingOverlay(number)
  return strings.editor.missingAudio(number)
}
