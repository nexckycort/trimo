import { setBackground } from '@trimo/core'
import { useEffect, useRef } from 'react'
import { strings } from '@/i18n/strings'
import {
  commitPreview,
  editorStore,
  previewEdit,
  startPreview,
} from '../editor-store'

export function CustomColor({ color }: { color: string | null }) {
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const element = input.current
    element?.addEventListener('change', commitPreview)
    return () => element?.removeEventListener('change', commitPreview)
  }, [])

  return (
    <label className='flex items-center justify-between gap-3 text-sm'>
      {strings.webVisual.customColor}
      <input
        ref={input}
        type='color'
        value={color ?? DEFAULT_COLOR}
        onChange={(event) => {
          const next = event.target.value
          if (!editorStore.state.draft) startPreview()
          previewEdit((project) =>
            setBackground(project, { kind: 'color', color: next })
          )
        }}
        className='h-8 w-12 cursor-pointer rounded-md border bg-transparent'
      />
    </label>
  )
}

const DEFAULT_COLOR = '#000000'
