import { constants, openAsBlob } from 'node:fs'
import { copyFile, open, realpath, rename, rm, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { AgentError } from '@trimo/agent'
import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  decodeProject,
  decodeProjectArchive,
  encodeProject,
  type Project,
} from '@trimo/core'
import {
  entryStream,
  entryText,
  readZipEntries,
  writeZip,
} from '@trimo/core/project-zip'

const MAX_JSON_BYTES = 64 * 1024 * 1024

const exists = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'EEXIST'

export const readOptionalText = (path: string, maxBytes: number) =>
  stat(path).then(
    async (info) => {
      if (!info.isFile() || info.size > maxBytes)
        throw new AgentError('invalid', `Unreadable sidecar: ${path}`)
      return (await openAsBlob(path)).text()
    },
    (error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        return null
      throw error
    }
  )

const fileStamp = async (path: string) => {
  const info = await stat(path, { bigint: true })
  if (!info.isFile())
    throw new AgentError('open_failed', `Expected a project file: ${path}`)
  return {
    version: [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(
      ':'
    ),
    mode: Number(info.mode) & 0o777,
  }
}

export const writeAtomic = async (
  path: string,
  write: (file: Awaited<ReturnType<typeof open>>) => Promise<unknown>,
  beforeRename?: () => Promise<void>,
  mode = 0o600
) => {
  const temp = join(dirname(path), `.trimo-${crypto.randomUUID()}.tmp`)
  const file = await open(temp, 'wx', mode)
  try {
    try {
      await write(file)
      await file.chmod(mode)
      await file.sync()
    } finally {
      await file.close()
    }
    await beforeRename?.()
    await rename(temp, path)
  } finally {
    await rm(temp, { force: true })
  }
}

export const openProjectFile = async (requestedPath: string) => {
  const path = await realpath(requestedPath).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      throw new AgentError(
        'file_not_found',
        `Project file not found: ${requestedPath}`
      )
    throw error
  })
  let stamp = await fileStamp(path)
  const assertUnchanged = async () => {
    const current = await fileStamp(path).catch(() => null)
    if (current?.version !== stamp.version)
      throw new AgentError(
        'stale_state',
        'Project file changed on disk',
        'Reopen with open_project_file and discardChanges: true, or restart the CLI with the current file'
      )
  }
  const blob = await openAsBlob(path)
  const magic = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  const archive = magic[0] === 0x50 && magic[1] === 0x4b
  const entries = archive
    ? await readZipEntries(blob).catch(() => {
        throw new AgentError('open_failed', `Unreadable Trimo archive: ${path}`)
      })
    : []
  const byName = new Map(entries.map((entry) => [entry.name, entry]))
  if (byName.size !== entries.length)
    throw new AgentError(
      'open_failed',
      'Trimo archive contains duplicate entries'
    )
  const text = (name: string) => {
    const entry = byName.get(name)
    return entry && entry.size <= MAX_JSON_BYTES
      ? entryText(blob, entry).catch(() => null)
      : null
  }
  const decoded = archive
    ? decodeProjectArchive({
        manifest: await text(ARCHIVE_MANIFEST),
        project: await text(ARCHIVE_PROJECT),
        files: [...byName.keys()],
      })
    : decodeProject(blob.size <= MAX_JSON_BYTES ? await blob.text() : '')
  if (decoded._tag === 'FromNewerVersion')
    throw new AgentError(
      'open_failed',
      `This ${'archive' in decoded ? 'archive format' : 'project'} version (${decoded.version}) requires a newer Trimo version`
    )
  if (decoded._tag !== 'Ok')
    throw new AgentError('open_failed', `Invalid Trimo project file: ${path}`)
  await assertUnchanged()
  let migratedFrom = decoded.migratedFrom
  let backupPath: string | undefined

  return {
    path,
    archive,
    project: decoded.project,
    migratedFrom,
    async hasMedia(uri: string) {
      if (archive) return byName.has(uri)
      if (!uri) return false
      const mediaPath =
        isAbsolute(uri) || !URL.canParse(uri)
          ? resolve(dirname(path), uri)
          : uri.startsWith('file:')
            ? new URL(uri)
            : null
      if (!mediaPath) return false
      return stat(mediaPath).then(
        (info) => info.isFile(),
        () => false
      )
    },
    async save(project: Project) {
      await assertUnchanged()
      const data = encodeProject(project)
      if (Buffer.byteLength(data) > MAX_JSON_BYTES)
        throw new AgentError('invalid', 'Project file size limit reached')
      await writeAtomic(
        path,
        async (file) => {
          if (!archive) return file.writeFile(data)
          const source = await openAsBlob(path)
          const contents = await readZipEntries(source)
          await writeZip(
            async (position, bytes) => {
              let offset = 0
              while (offset < bytes.length) {
                // oxlint-disable-next-line eslint/no-await-in-loop -- each retry writes the bytes the previous partial write left.
                const result = await file.write(
                  bytes,
                  offset,
                  bytes.length - offset,
                  position + offset
                )
                if (result.bytesWritten === 0)
                  throw new AgentError('internal', 'Archive write stalled')
                offset += result.bytesWritten
              }
            },
            contents.map((entry) => ({
              path: entry.name,
              blob:
                entry.name === ARCHIVE_PROJECT
                  ? new Blob([data])
                  : {
                      size: entry.size,
                      stream: () => entryStream(source, entry),
                    },
            })),
            new Date()
          )
        },
        async () => {
          await assertUnchanged()
          if (migratedFrom === null || backupPath) return
          const backup = `${path}.v${migratedFrom}.backup`
          const flags = constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL
          backupPath = await copyFile(path, backup, flags).then(
            () => backup,
            async (error: unknown) => {
              if (!exists(error)) throw error
              const unique = `${backup}.${crypto.randomUUID()}`
              await copyFile(path, unique, flags)
              return unique
            }
          )
          await assertUnchanged()
        },
        stamp.mode
      )
      stamp = await fileStamp(path)
      migratedFrom = null
      return { path, ...(backupPath && { backupPath }) }
    },
  }
}
