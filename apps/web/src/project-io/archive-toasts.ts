import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import type { ImportResult } from './import-project'

export const exportWithProgress = async (project: {
  id: string
  name: string
}) => {
  const { exportProject } = await import('./export-project')
  const id = toast.loading(strings.archive.exporting(0))
  const shown = { percent: 0 }
  const result = await exportProject(project.id, (fraction) => {
    const percent = Math.floor(fraction * 100)
    if (percent === shown.percent) return
    shown.percent = percent
    toast.loading(strings.archive.exporting(percent), { id })
  }).catch((error: unknown) => {
    reportError(error, { area: 'project-archive', step: 'export' })
    return 'Failed' as const
  })
  if (result === 'Ok')
    toast.success(strings.archive.exported(project.name), { id })
  if (result === 'Cancelled') toast.dismiss(id)
  if (result === 'Failed') toast.error(strings.archive.exportFailed, { id })
}

export const importWithProgress = async (archive: File) => {
  const { importProjectArchive } = await import('./import-project')
  const id = toast.loading(strings.archive.importing)
  const result = await importProjectArchive(archive).catch(
    (error: unknown): ImportResult => {
      reportError(error, { area: 'project-archive', step: 'import' })
      return { _tag: 'Failed' }
    }
  )
  if (result._tag === 'Ok') {
    toast.dismiss(id)
    return result.id
  }
  toast.error(strings.archive.importFailed, {
    id,
    description: FAILURES[result._tag],
  })
  return null
}

const FAILURES = {
  NotAProject: strings.archive.notAProject,
  Corrupt: strings.archive.corrupt,
  FromNewerVersion: strings.archive.fromNewerVersion,
  NoSpace: strings.archive.noSpace,
  Failed: undefined,
}

export const isProjectArchive = (file: File) =>
  file.name.toLowerCase().endsWith('.trimo')
