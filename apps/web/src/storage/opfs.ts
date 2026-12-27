export const directory = async (path: string) => {
  const root = await navigator.storage.getDirectory()
  if (!path) return root
  return path
    .split('/')
    .reduce(
      (parent, name) =>
        parent.then((handle) =>
          handle.getDirectoryHandle(name, { create: true })
        ),
      Promise.resolve(root)
    )
}

export const readFile = async (path: string) => {
  const handle = await fileHandle(path).catch(notFound)
  return handle ? handle.getFile() : null
}

export const readText = async (path: string) =>
  (await readFile(path))?.text() ?? null

export const writeFile = async (path: string, data: Blob | ReadableStream) => {
  const location = split(path)
  const handle = await (
    await directory(location.dir)
  ).getFileHandle(location.name, { create: true })
  const stream = data instanceof Blob ? data.stream() : data
  await stream.pipeTo(await handle.createWritable())
}

export const writeResumableStream = async (
  path: string,
  stream: ReadableStream<Uint8Array>,
  offset: number
) => {
  const location = split(path)
  const handle = await (
    await directory(location.dir)
  ).getFileHandle(location.name, { create: true })
  const writable = await handle.createWritable({ keepExistingData: offset > 0 })
  if (offset > 0) await writable.seek(offset)
  const piped = await stream
    .pipeTo(writable, { preventAbort: true, preventClose: true })
    .then(
      () => true,
      () => false
    )
  await writable.close()
  return piped
}

export const moveFile = async (from: string, to: string) => {
  const source = await fileHandle(from)
  const location = split(to)
  await source.move(await directory(location.dir), location.name)
}

export const writeText = (path: string, text: string) =>
  writeFile(path, new Blob([text]))

export const fileExists = async (path: string) =>
  (await fileHandle(path).catch(notFound)) !== null

export const removeFile = async (path: string) => {
  const location = split(path)
  await (
    await directory(location.dir)
  )
    .removeEntry(location.name)
    .catch(notFound)
}

export const removeDirectory = async (path: string) => {
  const location = split(path)
  await (
    await directory(location.dir)
  )
    .removeEntry(location.name, { recursive: true })
    .catch(notFound)
}

export const removeAllExcept = async (
  path: string,
  kept: ReadonlySet<string>
) => {
  const folder = await directory(path)
  for await (const name of folder.keys())
    if (!kept.has(name))
      await folder.removeEntry(name, { recursive: true }).catch(() => undefined)
}

export const listFiles = async (dirName: string) => {
  const files: FileSystemFileHandle[] = []
  for await (const handle of (await directory(dirName)).values())
    if (handle.kind === 'file') files.push(handle)
  return files
}

export const requestPersistence = () => {
  persistence ??= navigator.storage
    .persisted()
    .then((persisted) => persisted || navigator.storage.persist())
  return persistence
}

let persistence: Promise<boolean> | null = null

const fileHandle = async (path: string) => {
  const location = split(path)
  return (await directory(location.dir)).getFileHandle(location.name)
}

const split = (path: string) => {
  const slash = path.lastIndexOf('/')
  return { dir: path.slice(0, Math.max(slash, 0)), name: path.slice(slash + 1) }
}

const notFound = (error: unknown) => {
  if (error instanceof DOMException && error.name === 'NotFoundError')
    return null
  throw error
}
