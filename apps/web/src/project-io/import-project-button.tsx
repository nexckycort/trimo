import { ARCHIVE_EXTENSION, ARCHIVE_MIME_TYPE } from '@trimo/core'
import { useRef } from 'react'
import DownloadIcon from '~icons/material-symbols/download'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { importWithProgress } from './archive-toasts'

export function ImportProjectButton() {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant='ghost' onClick={() => input.current?.click()}>
        <DownloadIcon />
        {strings.projects.importProject}
      </Button>
      <input
        ref={input}
        type='file'
        accept={`.${ARCHIVE_EXTENSION},${ARCHIVE_MIME_TYPE}`}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void importWithProgress(file)
        }}
      />
    </>
  )
}
