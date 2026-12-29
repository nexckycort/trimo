import type { Project } from '@trimo/core'
import { fileExists, readText, writeText } from './opfs'

export const withMediaReferences = <T>(run: () => Promise<T>) =>
  navigator.locks.request('trimo-media-references', {}, run)

export const isManagedMedia = (uri: string) =>
  uri.startsWith('media/') ||
  uri.startsWith('luts/') ||
  uri.startsWith('fonts/')

export const projectMedia = (project: Project) => [
  ...Object.values(project.assets),
  ...Object.values(project.luts ?? {}),
  ...Object.values(project.fonts ?? {}),
]

export const writeMediaReferences = (
  path: string,
  text: string,
  references: readonly { uri: string }[]
) =>
  withMediaReferences(async () => {
    const paths = new Set(
      references.map((asset) => asset.uri).filter(isManagedMedia)
    )
    const missing = (
      await Promise.all(
        [...paths].map(async (uri) => ((await fileExists(uri)) ? null : uri))
      )
    ).filter((uri) => uri !== null)
    if (missing.length > 0) {
      const previous = await readText(path)
      for (const uri of missing)
        if (previous === null || previous.indexOf(JSON.stringify(uri)) < 0)
          throw new Error('Media was removed before it could be saved')
    }
    await writeText(path, text)
  })
