import type { HeadlessManifest } from '@trimo/agent'
import { addImported, createProject, type Asset } from '@trimo/core'
import { mediaPath, toAsset } from '@/media/imported-media'
import { probeMedia } from '@/media/probe'
import { importProjectArchive } from '@/project-io/import-project'
import { loadProject } from '@/projects/project-storage'
import { readFile, removeFile, writeFile } from '@/storage/opfs'

export const prepareRenderProject = async (
  manifest: typeof HeadlessManifest.Type,
  request: (path: string) => Promise<Response>,
  progress: (fraction: number) => void
) => {
  const files = manifest.inputs
  if (manifest.archive) {
    const source = files[0]
    if (!source || files.length !== 1)
      throw new Error('A render accepts one project archive')
    const path = 'render-input/project.trimo'
    const archive = await receiveFile(path, source, () => request('/inputs/0'))
    try {
      const imported = await importProjectArchive(archive)
      if (imported._tag !== 'Ok')
        throw new Error(`Could not import the Trimo archive: ${imported._tag}`)
      const loaded = await loadProject(imported.id)
      if (loaded._tag !== 'Ok')
        throw new Error(`Could not load the imported project: ${loaded._tag}`)
      progress(1)
      return loaded.project
    } finally {
      await removeFile(path)
    }
  }
  const assets = await files.reduce<Promise<Asset[]>>(
    (pending, source, index) =>
      pending.then(async (collected) => {
        const id = crypto.randomUUID()
        const path = mediaPath(id, { name: source.name, type: source.mime })
        const file = await receiveFile(path, source, () =>
          request(`/inputs/${index}`)
        )
        const asset = toAsset(
          await probeMedia(file, { platformCodecsOnly: true }),
          id,
          path
        )
        if (!asset)
          throw new Error(`Could not decode ${source.name} with this browser`)
        progress((index + 1) / files.length)
        return [...collected, asset]
      }),
    Promise.resolve([])
  )
  return addImported(
    createProject({ id: crypto.randomUUID(), name: 'Render', now: Date.now() }),
    assets,
    () => crypto.randomUUID()
  )
}

const receiveFile = async (
  path: string,
  source: { name: string; mime: string },
  request: () => Promise<Response>
) => {
  const response = await request()
  if (!response.body)
    throw new Error(`No input data received for ${source.name}`)
  await writeFile(path, response.body)
  const blob = await readFile(path)
  if (!blob) throw new Error(`Could not open ${source.name}`)
  return new File([blob], source.name, { type: source.mime })
}
