import { Range, Root, Thumb, Track } from '@radix-ui/react-slider'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Slider({
  className,
  value,
  defaultValue,
  min = 0,
  max = 100,
  'aria-label': label,
  'aria-valuetext': valueText,
  ...props
}: ComponentProps<typeof Root>) {
  const thumbs = (value ?? defaultValue ?? [min]).length
  return (
    <Root
      data-slot='slider'
      value={value}
      defaultValue={defaultValue}
      min={min}
      max={max}
      className={cn(
        'relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
        className
      )}
      {...props}
    >
      <Track
        data-slot='slider-track'
        className='relative grow overflow-hidden rounded-full bg-muted data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5'
      >
        <Range
          data-slot='slider-range'
          className='absolute bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full'
        />
      </Track>
      {Array.from({ length: thumbs }, (_, index) => (
        <Thumb
          data-slot='slider-thumb'
          key={index}
          aria-label={label}
          aria-valuetext={valueText}
          className='block size-4 shrink-0 rounded-full border border-primary bg-background shadow-sm ring-ring/50 transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50'
        />
      ))}
    </Root>
  )
}
