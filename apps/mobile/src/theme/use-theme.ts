import { createContext, use } from 'react'
import {
  type ImageStyle,
  StyleSheet,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { type Palette, type ThemeName, themes } from '@/constants/theme'

export const ThemeContext = createContext<ThemeName>('dark')

export const useColors = () => themes[use(ThemeContext)]

export const createStyles = <
  S extends Record<string, ViewStyle | TextStyle | ImageStyle>,
>(
  factory: (colors: Palette) => S
) => {
  const sheets = {
    light: StyleSheet.create(factory(themes.light)),
    dark: StyleSheet.create(factory(themes.dark)),
  }
  return () => sheets[use(ThemeContext)]
}
