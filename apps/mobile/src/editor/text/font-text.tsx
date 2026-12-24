import { Text, type TextProps } from 'react-native'
import { useFontFace } from './fonts'

export function FontText({
  font,
  style,
  ...props
}: TextProps & { font: string }) {
  return <Text {...props} style={[style, useFontFace(font)]} />
}
