import { useState } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { ColorPicker } from '@/components/ui/color-picker'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { hasBrandColor, MAX_BRAND_COLORS } from './brand-kit'
import { rememberCustomColor, saveBrandColor, useBrandKit } from './brand-store'

export function CustomColorDialog({
  open,
  initial,
  onOpenChange,
  onApply,
}: {
  open: boolean
  initial: string
  onOpenChange: (open: boolean) => void
  onApply: (hex: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <CustomColorForm
          initial={initial}
          onCancel={() => onOpenChange(false)}
          onApply={(hex) => {
            onApply(hex)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function CustomColorForm({
  initial,
  onCancel,
  onApply,
}: {
  initial: string
  onCancel: () => void
  onApply: (hex: string) => void
}) {
  const styles = useStyles()
  const [draft, setDraft] = useState(initial)
  const [save, setSave] = useState(false)
  const saved = useBrandKit((kit) => hasBrandColor(kit.colors, draft))
  const full = useBrandKit((kit) => kit.colors.length >= MAX_BRAND_COLORS)
  return (
    <>
      <DialogHeader>
        <DialogTitle>{strings.brand.custom}</DialogTitle>
      </DialogHeader>
      <ColorPicker
        value={draft}
        labels={strings.brand.picker}
        onValueChange={setDraft}
      />
      {saved || full ? null : (
        <View style={styles.save}>
          <Text style={styles.saveLabel}>{strings.brand.alsoSave}</Text>
          <Switch
            checked={save}
            accessibilityLabel={strings.brand.alsoSave}
            onCheckedChange={setSave}
          />
        </View>
      )}
      <DialogFooter>
        <Button variant='ghost' onPress={onCancel}>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </Button>
        <Button
          onPress={() => {
            if (save) saveBrandColor(draft)
            rememberCustomColor(draft)
            onApply(draft)
          }}
        >
          <ButtonText>{strings.brand.apply}</ButtonText>
        </Button>
      </DialogFooter>
    </>
  )
}

const useStyles = createStyles((theme) => ({
  save: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  saveLabel: { flex: 1, color: theme.foreground, fontSize: 15 },
}))
