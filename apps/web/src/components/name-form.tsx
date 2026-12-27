import { Button } from '@/components/ui/button'
import {
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'

export function NameForm({
  name,
  title,
  label,
  required,
  maxLength,
  onSave,
}: {
  name: string
  title: string
  label: string
  required?: boolean
  maxLength?: number
  onSave: (name: string) => void
}) {
  return (
    <DialogContent aria-describedby={undefined}>
      <form
        className='grid gap-4'
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('name')
          const typed = typeof value === 'string' ? value.trim() : ''
          if (typed || !required) onSave(typed)
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Input
          name='name'
          aria-label={label}
          defaultValue={name}
          required={required}
          maxLength={maxLength}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button' variant='outline'>
              {strings.common.cancel}
            </Button>
          </DialogClose>
          <Button type='submit'>{strings.common.save}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
