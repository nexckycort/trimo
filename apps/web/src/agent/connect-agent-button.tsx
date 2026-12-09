import { useState } from 'react'
import SmartToyIcon from '~icons/material-symbols/smart-toy-outline'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import { setAgentState } from './agent-store'
import { parsePairingInput } from './pairing-link'

export function ConnectAgentButton() {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  const copy = strings.webAgent
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant='ghost' size='icon' aria-label={copy.connect}>
          <SmartToyIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.connect}</DialogTitle>
          <DialogDescription>{copy.codeLabel}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const pairing = parsePairingInput(value)
            if (!pairing) {
              setInvalid(true)
              return
            }
            setInvalid(false)
            setAgentState({ status: 'consent', pairing })
            setOpen(false)
            setValue('')
          }}
        >
          <Input
            autoFocus
            autoComplete='off'
            value={value}
            aria-label={copy.codeLabel}
            aria-invalid={invalid}
            onChange={(event) => {
              setValue(event.currentTarget.value)
              setInvalid(false)
            }}
          />
          {invalid && (
            <p className='mt-2 text-sm text-destructive'>{copy.codeInvalid}</p>
          )}
          <DialogFooter className='mt-4'>
            <Button type='submit'>{copy.confirm}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
