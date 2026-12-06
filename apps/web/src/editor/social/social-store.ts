import { createStore, useSelector } from '@tanstack/react-store'
import { editorStore } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import type { SocialLayout } from './social-geometry'

export const socialStore = createStore<{
  projectId: string
  layout: SocialLayout | 'off'
}>({ projectId: '', layout: 'off' })

export const setSocialLayout = (layout: SocialLayout | 'off') =>
  socialStore.setState(() => ({
    layout,
    projectId: editorStore.state.history.present.id,
  }))

export const useSocialLayout = () => {
  const projectId = useToolState((state) => state.project.id)
  return useSelector(socialStore, (state) =>
    state.projectId === projectId ? state.layout : 'off'
  )
}
