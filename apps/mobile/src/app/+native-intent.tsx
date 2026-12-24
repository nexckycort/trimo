import { getSharedPayloads } from 'expo-sharing'
import { sharedPresetPath } from '@/editor/filters/shared-preset-route'
import { launchPath } from '@/editor/session/resume'
import { isMediaFile } from '@/lib/media-files'
import { editingProjectId } from '@/lib/session-storage'
import { isFromTemplate } from '@/lib/template-storage'
import { importPath } from '@/project-io/import-route'
import {
  isShareIntent,
  sharedMediaPath,
} from '@/shared-media/shared-media-route'

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string
  initial: boolean
}) {
  if (isShareIntent(path)) return receivedMediaPath()
  if (path.startsWith('file://') || path.startsWith('content://'))
    return isMediaFile(path) ? sharedMediaPath([path]) : importPath(path)
  const shared = sharedPresetPath(path)
  if (shared !== null) return shared
  if (!initial) return path
  const id = editingProjectId()
  return launchPath(
    path,
    id === null ? null : { id, fromTemplate: isFromTemplate(id) }
  )
}

const receivedMediaPath = () => {
  const uris = getSharedPayloads()
    .filter(
      (payload) =>
        payload.shareType === 'video' || payload.shareType === 'image'
    )
    .map((payload) => payload.value)
  return uris.length === 0 ? '/' : sharedMediaPath(uris)
}
