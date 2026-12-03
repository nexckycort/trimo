import type { ReactNode } from 'react'
import { StyleSheet, Text } from 'react-native'
import { color, font } from './tokens'

export function Label({
  nativeID,
  children,
}: {
  nativeID?: string
  children: ReactNode
}) {
  return (
    <Text nativeID={nativeID} style={styles.label}>
      {children}
    </Text>
  )
}

const styles = StyleSheet.create({
  label: { ...font.label, color: color.mutedForeground },
})
