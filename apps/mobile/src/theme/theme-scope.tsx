import type { ThemeName } from '@trimo/theme'
import type { ReactNode } from 'react'
import { ThemeContext } from './use-theme'

export function ThemeScope({
  name,
  children,
}: {
  name: ThemeName
  children: ReactNode
}) {
  return <ThemeContext value={name}>{children}</ThemeContext>
}
