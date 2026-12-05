import type { ReactNode } from 'react'
import type { ThemeName } from '@/constants/theme'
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
