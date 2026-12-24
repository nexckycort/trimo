import {
  matchesKeyboardEvent,
  useFormatForDisplay,
} from '@tanstack/react-hotkeys'
import { styleLinkedTexts, type TextOverlay } from '@trimo/core'
import { useEffect, useId, useRef, useState } from 'react'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { edit } from '../editor-store'
import { HOTKEY_LABEL } from '../hotkeys'
import { closePanel } from '../tools/tool-store'
import { useSelectedText } from './selected-text'
import { TemplateLibrary } from './templates-panel'

export function TextEditPanel() {
  const text = useSelectedText()
  if (!text) return null
  return (
    <div className='flex flex-col gap-4'>
      <TextField key={text.id} text={text} />
      <section className='flex flex-col gap-2'>
        <h3 className='text-xs font-medium text-muted-foreground'>
          {strings.textTemplates.title}
        </h3>
        <TemplateLibrary text={text} />
      </section>
    </div>
  )
}

function TextField({ text }: { text: TextOverlay }) {
  const [draft, setDraft] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const hintId = useId()
  const formatForDisplay = useFormatForDisplay()

  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])

  const commit = () => {
    const value = draft?.trim()
    setDraft(null)
    if (value && value !== text.text)
      edit((project) => styleLinkedTexts(project, text.id, { text: value }))
  }

  return (
    <div className='flex flex-col gap-1.5'>
      <textarea
        ref={field}
        aria-label={strings.text.contentLabel}
        aria-describedby={hintId}
        value={draft ?? text.text}
        rows={3}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (matchesKeyboardEvent(event.nativeEvent, 'Mod+Enter')) {
            event.preventDefault()
            commit()
            return
          }
          if (event.key !== 'Escape') return
          event.preventDefault()
          if (draft === null) closePanel()
          setDraft(null)
        }}
        className={cn(
          'w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none md:text-sm',
          'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'
        )}
      />
      <p id={hintId} className='text-xs text-muted-foreground'>
        {strings.webText.saveHint(formatForDisplay('Mod+Enter', HOTKEY_LABEL))}
      </p>
    </div>
  )
}
