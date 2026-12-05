import { launchPath } from '@/editor/session/resume'
import { editingProjectId } from '@/lib/session-storage'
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
  return initial ? launchPath(path, editingProjectId()) : path
}
