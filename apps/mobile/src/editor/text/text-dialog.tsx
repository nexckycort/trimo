import { useId, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function TextDialog({
  open,
  text,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  text: string
  onOpenChange: (open: boolean) => void
  onSubmit: (text: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <TextForm
          text={text}
          onCancel={() => onOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  )
}

function TextForm({
  text,
  onCancel,
  onSubmit,
}: {
  text: string
  onCancel: () => void
  onSubmit: (text: string) => void
}) {
  const [value, setValue] = useState(text)
  const labelId = useId()
  const trimmed = value.trim()
  const submit = () => {
    if (trimmed) onSubmit(trimmed)
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{strings.text.edit}</DialogTitle>
      </DialogHeader>
      <View style={styles.field}>
        <Label nativeID={labelId}>{strings.text.contentLabel}</Label>
        <Input
          value={value}
          onChangeText={setValue}
          onSubmitEditing={submit}
          submitBehavior='submit'
          returnKeyType='done'
          autoFocus
          selectTextOnFocus
          accessibilityLabel={strings.text.contentLabel}
          aria-labelledby={labelId}
        />
      </View>
      <DialogFooter>
        <Button variant='ghost' onPress={onCancel}>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </Button>
        <Button disabled={!trimmed} onPress={submit}>
          <ButtonText>{strings.common.save}</ButtonText>
        </Button>
      </DialogFooter>
    </>
  )
}

const styles = StyleSheet.create({ field: { gap: Spacing.sm } })
