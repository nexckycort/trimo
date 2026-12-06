import { addOverlay } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { edit, editorStore, select } from '../editor-store'
import { closePanel } from '../tools/tool-store'
import { playheadUs } from '../transport'
import { type Sticker, STICKERS, stickerMedia, stickerUrl } from './stickers'

export function StickerPanel() {
  return (
    <div
      role='group'
      aria-label={strings.stickers.stickers}
      className='grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2'
    >
      {STICKERS.map((sticker) => (
        <button
          key={sticker.name}
          type='button'
          aria-label={sticker.label}
          onClick={() => void place(sticker)}
          className='aspect-square rounded-xl bg-muted p-1.5 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50'
        >
          <img
            src={stickerUrl(sticker)}
            alt=''
            width={sticker.width}
            height={sticker.height}
            className='size-full object-contain'
          />
        </button>
      ))}
    </div>
  )
}

const place = async (sticker: Sticker) => {
  const atUs = playheadUs()
  const projectId = editorStore.state.history.present.id
  const asset = await stickerMedia(sticker).catch(() => {
    toast.error(strings.webProjects.saveFailed, { id: 'save-failed' })
    return null
  })
  if (!asset || editorStore.state.history.present.id !== projectId) return
  const overlayId = crypto.randomUUID()
  edit((project) => addOverlay(project, asset, overlayId, atUs))
  closePanel()
  select({ scope: 'overlay', id: overlayId })
}
