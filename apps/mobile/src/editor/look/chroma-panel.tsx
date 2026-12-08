import {
  type Chroma,
  DEFAULT_CHROMA,
  type Project,
  setOverlayChroma,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useSelectedOverlay, useTool } from '../tools/tool-context'
import { LookSlider } from './look-slider'

const KEY_COLORS = [
  { key: 'green', hex: '#00ff00' },
  { key: 'screenGreen', hex: '#00b140' },
  { key: 'blue', hex: '#0000ff' },
  { key: 'screenBlue', hex: '#0047bb' },
  { key: 'magenta', hex: '#ff00ff' },
] as const

export function ChromaPanel() {
  const styles = useStyles()
  const colors = useColors()
  const overlay = useSelectedOverlay()
  const { edit } = useTool()
  if (!overlay) return null
  const chroma = overlay.chroma ?? null
  const update = (next: Chroma | null) => {
    void Haptics.selectionAsync()
    edit((project) => setOverlayChroma(project, overlay.id, next))
  }
  const tuned = (project: Project, change: Partial<Chroma>) =>
    chroma
      ? setOverlayChroma(project, overlay.id, { ...chroma, ...change })
      : project
  return (
    <View style={styles.panel}>
      <View style={styles.swatches} accessibilityRole='radiogroup'>
        <Pressable
          accessibilityRole='radio'
          accessibilityLabel={strings.look.chromaOff}
          accessibilityState={{ checked: chroma === null }}
          hitSlop={8}
          onPress={() => update(null)}
          style={[styles.swatch, chroma === null ? styles.chosen : null]}
        >
          <SymbolView name={OFF} size={16} tintColor={colors.mutedForeground} />
        </Pressable>
        {KEY_COLORS.map((color) => (
          <Pressable
            key={color.key}
            accessibilityRole='radio'
            accessibilityLabel={strings.look.keyColors[color.key]}
            accessibilityState={{ checked: chroma?.color === color.hex }}
            hitSlop={8}
            onPress={() =>
              update({ ...(chroma ?? DEFAULT_CHROMA), color: color.hex })
            }
            style={[
              styles.swatch,
              swatches[color.key],
              chroma?.color === color.hex ? styles.chosen : null,
            ]}
          />
        ))}
      </View>
      <View style={styles.rows}>
        <LookSlider
          label={strings.look.similarity}
          value={chroma?.similarity ?? DEFAULT_CHROMA.similarity}
          range='unit'
          disabled={chroma === null}
          change={(project, similarity) => tuned(project, { similarity })}
        />
        <LookSlider
          label={strings.look.smoothness}
          value={chroma?.smoothness ?? DEFAULT_CHROMA.smoothness}
          range='unit'
          disabled={chroma === null}
          change={(project, smoothness) => tuned(project, { smoothness })}
        />
        <LookSlider
          label={strings.look.spill}
          value={chroma?.spill ?? DEFAULT_CHROMA.spill}
          range='unit'
          disabled={chroma === null}
          change={(project, spill) => tuned(project, { spill })}
        />
      </View>
    </View>
  )
}

const OFF = { ios: 'circle.slash', android: 'block', web: 'block' } as const

const swatches = StyleSheet.create({
  green: { backgroundColor: '#00ff00' },
  screenGreen: { backgroundColor: '#00b140' },
  blue: { backgroundColor: '#0000ff' },
  screenBlue: { backgroundColor: '#0047bb' },
  magenta: { backgroundColor: '#ff00ff' },
})

const useStyles = createStyles((colors) => ({
  panel: { flex: 1, paddingBottom: Spacing.md },
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  chosen: { borderWidth: 3, borderColor: colors.primary },
  rows: { paddingHorizontal: Spacing.lg },
}))
