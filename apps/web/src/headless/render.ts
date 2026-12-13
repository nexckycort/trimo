import { HeadlessManifest, type HeadlessEvent } from '@trimo/agent'
import { projectDurationUs } from '@trimo/core'
import { Schema } from 'effect'
import { openInEditor } from '@/editor/editor-store'
import { NO_SAVED_STEPS } from '@/editor/session/undo-history'
import { runExport } from '@/export/export-job'
import { inspectExport } from '@/export/export-report'
import { resolveExportSettings } from '@/export/resolve-export-settings'
import { waitForStabilization } from '@/export/stabilization-wait'
import { prepareRenderProject } from './render-project'

const token = location.hash.slice(1)

const request = async (path: string, method = 'GET', body?: BodyInit) => {
  const response = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    ...(body && { body }),
  })
  if (!response.ok)
    throw new Error(`The local renderer returned HTTP ${response.status}`)
  return response
}

const event = (payload: typeof HeadlessEvent.Type) =>
  request('/events', 'POST', JSON.stringify(payload))

const progress = (
  stage: 'import' | 'stabilization' | 'export' | 'transfer',
  fraction: number
) => void event({ type: 'progress', stage, fraction }).catch(() => undefined)

const render = async () => {
  const manifest = Schema.decodeUnknownSync(HeadlessManifest)(
    await (await request('/manifest')).json()
  )
  if (!crossOriginIsolated)
    throw new Error('The renderer requires cross-origin isolation')
  const project = await prepareRenderProject(manifest, request, (fraction) =>
    progress('import', fraction)
  )
  if (projectDurationUs(project) <= 0)
    throw new Error('The project has no timed media')
  const settings = await resolveExportSettings(project, manifest.settings)
  if (manifest.settings.audioOnly && !settings.audioOnly)
    throw new Error('The project has no audio to export')
  if (!settings.audioOnly && !(await navigator.gpu?.requestAdapter()))
    throw new Error('Headless Chromium did not provide a WebGPU adapter')
  openInEditor(project, NO_SAVED_STEPS)
  progress('stabilization', 0)
  await new Promise<void>((resolve) => waitForStabilization(project, resolve))
  const result = await runExport(
    project,
    settings,
    new AbortController().signal,
    (fraction) => progress('export', fraction)
  )
  try {
    const report = await inspectExport(result.file)
    progress('transfer', 0)
    await request('/output', 'PUT', result.file)
    await event({ type: 'complete', report })
  } finally {
    await result.release()
  }
}

if (location.hostname === '127.0.0.1' && /^[a-f0-9]{64}$/.test(token)) {
  history.replaceState(null, '', location.pathname)
  void render().catch((error: unknown) =>
    event({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    }).catch(() => undefined)
  )
}
