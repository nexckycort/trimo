import { type Palette, type ThemeName, themes } from '@trimo/theme'
import { createContext, use } from 'react'
import {
  type ImageStyle,
  StyleSheet,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { fontFamily } from './fonts'

export const ThemeContext = createContext<ThemeName>('dark')

export const useColors = () => themes[use(ThemeContext)]

type Styles = Record<string, ViewStyle | TextStyle | ImageStyle>

export const createStyles = <S extends Styles>(
  factory: (colors: Palette) => S
) => {
  const sheets = {
    light: StyleSheet.create(withUiFont(factory(themes.light))),
    dark: StyleSheet.create(withUiFont(factory(themes.dark))),
  }
  return () => sheets[use(ThemeContext)]
}

const withUiFont = <S extends Styles>(styles: S) => {
  Object.values(styles).forEach((style) => {
    if (
      ('fontSize' in style || 'fontWeight' in style) &&
      !('fontFamily' in style)
    )
      Object.assign(style, { fontFamily: fontFamily.ui })
  })
  return styles
}
