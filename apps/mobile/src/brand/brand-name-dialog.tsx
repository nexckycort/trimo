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
import type { BrandColor } from './brand-kit'

export function BrandNameDialog({
  open,
  color,
  onOpenChange,
  onRename,
}: {
  open: boolean
  color: BrandColor | null
  onOpenChange: (open: boolean) => void
  onRename: (name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {color ? (
          <NameForm
            key={color.id}
            name={color.name}
            onCancel={() => onOpenChange(false)}
            onRename={onRename}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function NameForm({
  name,
  onCancel,
  onRename,
}: {
  name: string
  onCancel: () => void
  onRename: (name: string) => void
}) {
  const [value, setValue] = useState(name)
  const labelId = useId()
  return (
    <>
      <DialogHeader>
        <DialogTitle>{strings.brand.renameTitle}</DialogTitle>
      </DialogHeader>
      <View style={styles.field}>
        <Label nativeID={labelId}>{strings.brand.nameLabel}</Label>
        <Input
          value={value}
          onChangeText={setValue}
          onSubmitEditing={() => onRename(value)}
          submitBehavior='submit'
          returnKeyType='done'
          maxLength={40}
          autoFocus
          selectTextOnFocus
          accessibilityLabel={strings.brand.nameLabel}
          aria-labelledby={labelId}
        />
      </View>
      <DialogFooter>
        <Button variant='ghost' onPress={onCancel}>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </Button>
        <Button onPress={() => onRename(value)}>
          <ButtonText>{strings.common.save}</ButtonText>
        </Button>
      </DialogFooter>
    </>
  )
}

const styles = StyleSheet.create({ field: { gap: Spacing.sm } })
