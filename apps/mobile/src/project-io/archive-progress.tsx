import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { Colors, Spacing } from '@/constants/theme'

export function ArchiveProgress({
  label,
}: {
  label: (percent: number) => string
}) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onArchiveProgress', (event) =>
      setProgress(event.progress)
    )
    return () => subscription.remove()
  }, [])

  const percent = Math.round(Math.min(Math.max(progress, 0), 1) * 100)
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label(percent)}</Text>
      <View
        accessibilityRole='progressbar'
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={styles.track}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: Spacing.md },
  label: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: Colors.primary },
})
