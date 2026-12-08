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

export function RenameDialog({
  open,
  name,
  title = strings.projects.renameTitle,
  onOpenChange,
  onRename,
}: {
  open: boolean
  name: string
  title?: string
  onOpenChange: (open: boolean) => void
  onRename: (name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <RenameForm
          name={name}
          title={title}
          onCancel={() => onOpenChange(false)}
          onRename={onRename}
        />
      </DialogContent>
    </Dialog>
  )
}

function RenameForm({
  name,
  title,
  onCancel,
  onRename,
}: {
  name: string
  title: string
  onCancel: () => void
  onRename: (name: string) => void
}) {
  const [value, setValue] = useState(name)
  const labelId = useId()
  const trimmed = value.trim()
  const submit = () => {
    if (trimmed) onRename(trimmed)
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <View style={styles.field}>
        <Label nativeID={labelId}>{strings.projects.nameLabel}</Label>
        <Input
          value={value}
          onChangeText={setValue}
          onSubmitEditing={submit}
          submitBehavior='submit'
          returnKeyType='done'
          autoFocus
          selectTextOnFocus
          accessibilityLabel={strings.projects.nameLabel}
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
