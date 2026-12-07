import { launchPath } from '@/editor/session/resume'
import { editingProjectId } from '@/lib/session-storage'
import { isFromTemplate } from '@/lib/template-storage'
import { importPath } from '@/project-io/import-route'

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string
  initial: boolean
}) {
  if (path.startsWith('file://') || path.startsWith('content://'))
    return importPath(path)
  if (!initial) return path
  const id = editingProjectId()
  return launchPath(
    path,
    id === null ? null : { id, fromTemplate: isFromTemplate(id) }
  )
}
