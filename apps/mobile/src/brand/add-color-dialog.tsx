import { useState } from 'react'
import { Button, ButtonText } from '@/components/ui/button'
import { ColorPicker } from '@/components/ui/color-picker'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { strings } from '@/i18n/strings'
import { saveBrandColor } from './brand-store'

export function AddColorDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <AddColorForm
          onCancel={() => onOpenChange(false)}
          onAdd={(hex) => {
            saveBrandColor(hex)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function AddColorForm({
  onCancel,
  onAdd,
}: {
  onCancel: () => void
  onAdd: (hex: string) => void
}) {
  const [draft, setDraft] = useState('#5b8cff')
  return (
    <>
      <DialogHeader>
        <DialogTitle>{strings.brand.addColor}</DialogTitle>
      </DialogHeader>
      <ColorPicker
        value={draft}
        labels={strings.brand.picker}
        onValueChange={setDraft}
      />
      <DialogFooter>
        <Button variant='ghost' onPress={onCancel}>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </Button>
        <Button onPress={() => onAdd(draft)}>
          <ButtonText>{strings.common.save}</ButtonText>
        </Button>
      </DialogFooter>
    </>
  )
}
