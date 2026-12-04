import { StyleSheet } from 'react-native'

export const TEXT_COLORS = [
  { key: 'white', hex: '#ffffff' },
  { key: 'black', hex: '#000000' },
  { key: 'yellow', hex: '#ffd60a' },
  { key: 'red', hex: '#ff453a' },
  { key: 'blue', hex: '#0a84ff' },
] as const

export const swatches = StyleSheet.create({
  white: { backgroundColor: '#ffffff' },
  black: { backgroundColor: '#000000' },
  yellow: { backgroundColor: '#ffd60a' },
  red: { backgroundColor: '#ff453a' },
  blue: { backgroundColor: '#0a84ff' },
})
