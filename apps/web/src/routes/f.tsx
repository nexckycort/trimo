import { createFileRoute } from '@tanstack/react-router'
import { SharedPresetPage } from '@/editor/filters/shared-preset-page'

export const Route = createFileRoute('/f')({
  validateSearch: (search): { d?: string } =>
    typeof search.d === 'string' ? { d: search.d } : {},
  component: SharedPresetPage,
})
