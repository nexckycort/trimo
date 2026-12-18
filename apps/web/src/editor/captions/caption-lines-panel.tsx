import {
  captionsInOrder,
  formatTimecode,
  styleText,
  type TextOverlay,
} from '@trimo/core'
import { useMemo } from 'react'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { writePlayheadUs } from '../timeline/playhead'
import { useToolState } from '../tools/tool-hooks'
import { transport } from '../transport'
import { CaptionBatchPanel } from './caption-batch-panel'

export const CAPTION_LINES_TOOL = 'text.captionLines'

export function CaptionLinesPanel() {
  const project = useToolState((state) => state.project)
  const captions = useMemo(() => captionsInOrder(project), [project])
  if (captions.length === 0)
    return (
      <p className='text-sm text-muted-foreground'>
        {strings.captions.noLines}
      </p>
    )
  return (
    <div className='flex flex-col gap-3'>
      <CaptionBatchPanel project={project} />
      <ol className='flex flex-col gap-1.5'>
        {captions.map((caption) => (
          <CaptionLine key={caption.id} caption={caption} />
        ))}
      </ol>
    </div>
  )
}

function CaptionLine({ caption }: { caption: TextOverlay }) {
  const time = formatTimecode(caption.startUs)
  const seek = () => writePlayheadUs(transport.playhead, caption.startUs)
  return (
    <li className='flex items-start gap-2 [contain-intrinsic-size:auto_2rem] [content-visibility:auto]'>
      <button
        type='button'
        aria-label={strings.captions.lineAt(time)}
        onClick={seek}
        className='mt-1.5 w-14 shrink-0 rounded-sm text-left text-xs text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50'
      >
        {time}
      </button>
      <textarea
        key={caption.text}
        defaultValue={caption.text}
        rows={Math.max(1, caption.text.split('\n').length)}
        aria-label={`${strings.captions.editLines} ${time}`}
        onFocus={seek}
        onBlur={(event) => {
          const value = event.target.value
          edit((project) => styleText(project, caption.id, { text: value }))
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            event.currentTarget.blur()
          }
          if (event.key === 'Escape') {
            event.currentTarget.value = caption.text
            event.currentTarget.blur()
          }
        }}
        className='min-w-0 flex-1 resize-none rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'
      />
    </li>
  )
}
