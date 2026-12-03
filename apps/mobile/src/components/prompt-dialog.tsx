import { useState } from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function PromptDialog({
  title,
  initialValue,
  onCancel,
  onSubmit,
}: {
  title: string
  initialValue: string
  onCancel: () => void
  onSubmit: (value: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  const trimmed = value.trim()
  const submit = () => {
    if (trimmed) onSubmit(trimmed)
  }
  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType='fade'
      onRequestClose={onCancel}
    >
      <View style={styles.scrim}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            onSubmitEditing={submit}
            autoFocus
            selectTextOnFocus
            returnKeyType='done'
            cursorColor={Colors.primary}
            selectionColor={Colors.primary}
            style={styles.input}
          />
          <View style={styles.actions}>
            <DialogButton label={strings.common.cancel} onPress={onCancel} />
            <DialogButton
              label={strings.common.save}
              disabled={!trimmed}
              onPress={submit}
            />
          </View>
        </View>
      </View>
    </Modal>
  )
}

function DialogButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      disabled={disabled}
      onPress={onPress}
      android_ripple={RIPPLE}
      style={styles.button}
    >
      <Text style={[styles.buttonText, disabled ? styles.disabled : null]}>
        {label}
      </Text>
    </Pressable>
  )
}

const RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.xl,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  dialog: {
    gap: Spacing.lg,
    padding: Spacing.xl,
    paddingBottom: Spacing.md,
    borderRadius: 28,
    backgroundColor: Colors.surfaceRaised,
  },
  title: { color: Colors.text, fontSize: 22 },
  input: {
    color: Colors.text,
    fontSize: 16,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: Colors.primary,
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
  button: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    overflow: 'hidden',
  },
  buttonText: { color: Colors.primary, fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.4 },
})
