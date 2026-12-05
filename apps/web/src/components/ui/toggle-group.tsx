import { Item, Root } from '@radix-ui/react-toggle-group'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function ToggleGroup({
  className,
  ...props
}: ComponentProps<typeof Root>) {
  return (
    <Root
      data-slot='toggle-group'
      className={cn(
        'flex w-fit items-center rounded-md border shadow-xs',
        className
      )}
      {...props}
    />
  )
}

export function ToggleGroupItem({
  className,
  ...props
}: ComponentProps<typeof Item>) {
  return (
    <Item
      data-slot='toggle-group-item'
      className={cn(
        'inline-flex h-8 min-w-8 flex-1 shrink-0 items-center justify-center gap-2 border-l px-2.5 text-sm font-medium whitespace-nowrap outline-none first:rounded-l-md first:border-l-0 last:rounded-r-md hover:bg-muted hover:text-muted-foreground focus-visible:z-10 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-accent data-[state=on]:text-accent-foreground',
        className
      )}
      {...props}
    />
  )
}
