import type { Project } from '@trimo/core'
import { useEffect } from 'react'
import { cancelPreview, previewEdit } from '../editor-store'
import { useTool } from './tool-context'

export const useLiveEdit = (
  change: (project: Project, value: number) => Project
) => {
  const { edit } = useTool()
  useEffect(() => cancelPreview, [])
  return {
    onValueChange: (value: number) =>
      previewEdit((project) => change(project, value)),
    onValueCommit: (value: number) => edit((project) => change(project, value)),
    onValueCancel: cancelPreview,
  }
}
