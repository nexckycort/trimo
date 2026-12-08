import { decodeStabilization } from '@trimo/core'

declare const self: DedicatedWorkerGlobalScope

self.addEventListener('message', (event: MessageEvent<string>) => {
  void readOpfsText(event.data).then(
    (text) => self.postMessage(decodeStabilization(text), []),
    () => self.postMessage(null, [])
  )
})

const readOpfsText = async (path: string) => {
  const parts = path.split('/')
  const name = parts.pop() ?? ''
  const folder = await parts.reduce<Promise<FileSystemDirectoryHandle>>(
    async (parent, part) => (await parent).getDirectoryHandle(part),
    navigator.storage.getDirectory()
  )
  return (await (await folder.getFileHandle(name)).getFile()).text()
}
