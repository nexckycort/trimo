import type { ReactNode } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

export function OptionTiles({
  label,
  value,
  onValueChange,
  className,
  disabled = false,
  children,
}: {
  label: string
  value: string
  disabled?: boolean
  onValueChange: (value: string) => void
  className?: string
  children: ReactNode
}) {
  return (
    <ToggleGroup
      type='single'
      aria-label={label}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next) onValueChange(next)
      }}
      className={cn(
        'grid w-full grid-cols-3 gap-2 border-0 shadow-none',
        className
      )}
    >
      {children}
    </ToggleGroup>
  )
}

export function OptionTile({
  value,
  label,
  children,
}: {
  value: string
  label: string
  children: ReactNode
}) {
  return (
    <ToggleGroupItem
      value={value}
      aria-label={label}
      className='h-auto min-w-0 flex-col gap-1 rounded-md border-0 p-1 font-normal first:rounded-md last:rounded-md hover:bg-muted data-[state=on]:bg-transparent data-[state=on]:[&>:first-child]:ring-2 data-[state=on]:[&>:first-child]:ring-tint'
    >
      {children}
      <span className='w-full truncate text-xs text-muted-foreground'>
        {label}
      </span>
    </ToggleGroupItem>
  )
}
