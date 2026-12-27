import { Spacing } from '@trimo/theme'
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
import { strings } from '@/i18n/strings'

export function NameDialog({
  open,
  title,
  label,
  name,
  maxLength,
  required = false,
  onOpenChange,
  onSave,
}: {
  open: boolean
  title: string
  label: string
  name: string
  maxLength?: number | undefined
  required?: boolean
  onOpenChange: (open: boolean) => void
  onSave: (name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <NameForm
          key={name}
          title={title}
          label={label}
          name={name}
          required={required}
          maxLength={maxLength}
          onCancel={() => onOpenChange(false)}
          onSave={onSave}
        />
      </DialogContent>
    </Dialog>
  )
}

function NameForm({
  title,
  label,
  name,
  maxLength,
  required,
  onCancel,
  onSave,
}: {
  title: string
  label: string
  name: string
  maxLength?: number | undefined
  required: boolean
  onCancel: () => void
  onSave: (name: string) => void
}) {
  const [value, setValue] = useState(name)
  const labelId = useId()
  const blocked = required && !value.trim()
  const save = () => {
    if (!blocked) onSave(value.trim())
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <View style={styles.field}>
        <Label nativeID={labelId}>{label}</Label>
        <Input
          value={value}
          onChangeText={setValue}
          onSubmitEditing={save}
          submitBehavior='submit'
          returnKeyType='done'
          maxLength={maxLength}
          autoFocus
          selectTextOnFocus
          accessibilityLabel={label}
          aria-labelledby={labelId}
        />
      </View>
      <DialogFooter>
        <Button variant='ghost' onPress={onCancel}>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </Button>
        <Button disabled={blocked} onPress={save}>
          <ButtonText>{strings.common.save}</ButtonText>
        </Button>
      </DialogFooter>
    </>
  )
}

const styles = StyleSheet.create({ field: { gap: Spacing.sm } })
