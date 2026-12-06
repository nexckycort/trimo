import {
  Item,
  Root,
  type ToggleGroupSingleProps,
} from '@radix-ui/react-toggle-group'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function OptionGrid({
  className,
  onValueChange,
  ...props
}: Omit<ToggleGroupSingleProps, 'type' | 'onValueChange'> & {
  value: string
  onValueChange: (value: string) => void
}) {
  return (
    <Root
      data-slot='option-grid'
      type='single'
      onValueChange={(value) => {
        if (value) onValueChange(value)
      }}
      className={cn(
        'grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1',
        className
      )}
      {...props}
    />
  )
}

export function OptionTile({
  label,
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof Item>, 'children'> & {
  label: string
  children: ReactNode
}) {
  return (
    <Item
      data-slot='option-tile'
      aria-label={label}
      className={cn(
        'group flex min-w-0 flex-col items-center gap-1 rounded-md p-1.5 text-xs text-muted-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:text-foreground',
        className
      )}
      {...props}
    >
      <span className='relative flex size-10 items-center justify-center overflow-hidden rounded-md border-2 border-transparent bg-muted group-data-[state=on]:border-primary [&_svg]:size-5'>
        {children}
      </span>
      <span className='w-full truncate text-center'>{label}</span>
    </Item>
  )
}
