import { useSelector } from '@tanstack/react-store'
// oxlint-disable-next-line trimo-style/no-import-alias -- shadcn's wrapper is also named Toaster
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { themePreference } from '@/theme/theme-preference'

export function Toaster(props: ToasterProps) {
  const theme = useSelector(themePreference)
  return (
    <Sonner
      theme={theme}
      className='toaster group [--normal-bg:var(--popover)] [--normal-border:var(--border)] [--normal-text:var(--popover-foreground)]'
      {...props}
    />
  )
}
