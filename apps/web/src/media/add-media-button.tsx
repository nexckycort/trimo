import { useRef } from 'react'
import AddIcon from '~icons/material-symbols/add'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { importMedia } from './import-media'
import { MEDIA_ACCEPT } from './imported-media'

export function AddMediaButton() {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button
        variant='secondary'
        size='sm'
        onClick={() => input.current?.click()}
      >
        <AddIcon />
        {strings.media.add}
      </Button>
      <input
        ref={input}
        type='file'
        multiple
        accept={MEDIA_ACCEPT}
        hidden
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])]
          event.currentTarget.value = ''
          void importMedia(files)
        }}
      />
    </>
  )
}
