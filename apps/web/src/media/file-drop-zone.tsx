import { type DragEvent, type ReactNode, useState } from 'react'
import UploadIcon from '~icons/material-symbols/upload'
import { cn } from '@/lib/utils'

export function FileDropZone({
  label,
  onDropFiles,
  className,
  children,
}: {
  label: string
  onDropFiles: (files: File[]) => void
  className?: string
  children: ReactNode
}) {
  const [dragging, setDragging] = useState(false)
  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDragging(true)
  }
  const onDragLeave = (event: DragEvent) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !event.currentTarget.contains(event.relatedTarget)
    )
      setDragging(false)
  }
  const onDrop = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setDragging(false)
    onDropFiles([...event.dataTransfer.files])
  }
  return (
    <div
      className={cn('relative', className)}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {children}
      {dragging && (
        <div className='pointer-events-none absolute inset-2 z-40 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary bg-primary-subtle text-lg font-medium'>
          <UploadIcon className='size-10 text-primary' />
          {label}
        </div>
      )}
    </div>
  )
}
