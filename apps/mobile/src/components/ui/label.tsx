import type { ReactNode } from 'react'
import { Text } from 'react-native'
import { createStyles } from '@/theme/use-theme'
import { font } from './tokens'

export function Label({
  nativeID,
  children,
}: {
  nativeID?: string
  children: ReactNode
}) {
  const styles = useStyles()
  return (
    <Text nativeID={nativeID} style={styles.label}>
      {children}
    </Text>
  )
}

const useStyles = createStyles((colors) => ({
  label: { ...font.label, color: colors.mutedForeground },
}))
