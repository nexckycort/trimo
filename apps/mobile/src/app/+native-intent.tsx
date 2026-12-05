import { importPath } from '@/project-io/import-route'

export function redirectSystemPath({
  path,
}: {
  path: string
  initial: boolean
}) {
  if (path.startsWith('file://') || path.startsWith('content://'))
    return importPath(path)
  return path
}
