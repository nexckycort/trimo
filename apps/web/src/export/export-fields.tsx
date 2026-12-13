import { useId } from 'react'

export function Setting<T extends string | number>({
  label,
  hint,
  options,
  value,
  select,
}: {
  label: string
  hint?: string
  options: readonly { value: T; label: string; disabled?: boolean }[]
  value: T
  select: (option: T) => void
}) {
  const hintId = useId()
  return (
    <label className='grid content-start gap-1.5 text-sm font-medium'>
      {label}
      <select
        aria-describedby={hint ? hintId : undefined}
        className='min-w-0 rounded-md border bg-background px-2 py-1.5 text-foreground'
        value={value}
        onChange={(event) => {
          const selected = options.find(
            (option) => String(option.value) === event.target.value
          )
          if (selected) select(selected.value)
        }}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      {hint ? (
        <span id={hintId} className='text-xs font-normal text-muted-foreground'>
          {hint}
        </span>
      ) : null}
    </label>
  )
}
