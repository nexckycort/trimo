import {
  estimateExportBytes,
  type ExportResolution,
  type Project,
} from '@trimo/core'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { locale, strings } from '@/i18n/strings'
import { createFormatBytes } from './format-bytes'

const formatBytes = createFormatBytes(locale)

export function ResolutionList({
  project,
  resolutions,
  selected,
  onSelect,
}: {
  project: Project
  resolutions: readonly ExportResolution[]
  selected: ExportResolution
  onSelect: (resolution: ExportResolution) => void
}) {
  return (
    <View accessibilityRole='radiogroup' style={styles.list}>
      {resolutions.map((resolution) => {
        const checked = resolution.label === selected.label
        return (
          <Pressable
            key={resolution.label}
            accessibilityRole='radio'
            accessibilityState={{ checked }}
            onPress={() => onSelect(resolution)}
            android_ripple={RIPPLE}
            style={[styles.row, checked && styles.rowChecked]}
          >
            <View style={styles.rowText}>
              <Text style={styles.label}>
                {`${resolution.label} · ${resolution.width}×${resolution.height}`}
              </Text>
              <Text style={styles.meta}>
                {strings.export.estimate(
                  formatBytes(estimateExportBytes(project, resolution))
                )}
              </Text>
            </View>
            {checked ? (
              <SymbolView
                name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                size={20}
                tintColor={Colors.primary}
              />
            ) : null}
          </Pressable>
        )
      })}
    </View>
  )
}

const RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  list: { gap: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  rowChecked: { borderColor: Colors.primary },
  rowText: { flex: 1, gap: 2 },
  label: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  meta: { color: Colors.textSecondary, fontSize: 13 },
})
