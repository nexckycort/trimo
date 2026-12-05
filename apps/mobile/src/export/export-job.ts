import type { ExportSettings, Project } from '@trimo/core'
import { create } from 'zustand'

export type ExportJob = { project: Project; settings: ExportSettings }

export const useExportJob = create<{ job: ExportJob | null }>(() => ({
  job: null,
}))
