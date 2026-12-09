import { decodeFrame } from '@trimo/agent'

export type InboundUpload = {
  stream: number
  assetId: string
  path: string
  name: string
  mime: string
  size: number
}

export type StoredUpload = Pick<
  InboundUpload,
  'assetId' | 'path' | 'name' | 'mime' | 'size'
>

type UploadSink = {
  write: (chunk: Uint8Array) => Promise<void>
  close: () => Promise<void>
  abort: () => Promise<void>
}

type UploadState = {
  upload: InboundUpload
  sink: Promise<UploadSink>
  writes: Promise<void>
  received: number
  resolve: (upload: StoredUpload) => void
  reject: (error: Error) => void
  complete: Promise<StoredUpload>
  signal?: AbortSignal
  cancel?: () => void
}

export const createInboundStreams = (
  openSink: (path: string) => Promise<UploadSink>,
  remove: (path: string) => Promise<void>
) => {
  const streams = new Map<number, UploadState>()

  const register = (
    uploads: readonly InboundUpload[],
    signal?: AbortSignal
  ): Promise<StoredUpload[]> =>
    Promise.all(
      uploads.map((upload) => {
        if (streams.has(upload.stream))
          return Promise.reject(new Error('Duplicate upload stream'))
        if (signal?.aborted)
          return Promise.reject(new Error('Upload cancelled'))
        let resolve!: (upload: StoredUpload) => void
        let reject!: (error: Error) => void
        const complete = new Promise<StoredUpload>((accept, fail) => {
          resolve = accept
          reject = fail
        })
        const state: UploadState = {
          upload,
          sink: openSink(upload.path),
          writes: Promise.resolve(),
          received: 0,
          resolve,
          reject,
          complete,
          ...(signal && { signal }),
        }
        state.cancel = () => fail(state, new Error('Upload cancelled'))
        signal?.addEventListener('abort', state.cancel, { once: true })
        streams.set(upload.stream, state)
        void state.sink.catch((error: unknown) => fail(state, asError(error)))
        return complete
      })
    )

  const write = async (frame: Uint8Array) => {
    const decoded = decodeFrame(frame)
    const state = streams.get(decoded.stream)
    if (!state) return undefined
    const total = state.received + decoded.payload.byteLength
    if (total > state.upload.size) {
      fail(state, new Error('Upload exceeded its declared size'))
      return undefined
    }
    state.received = total
    state.writes = state.writes
      .then(async () => (await state.sink).write(decoded.payload))
      .catch((error: unknown) => {
        fail(state, asError(error))
        throw error
      })
    await state.writes
    return { stream: decoded.stream, bytes: total }
  }

  const end = async (stream: number) => {
    const state = streams.get(stream)
    if (!state) return
    try {
      await state.writes
      if (state.received !== state.upload.size)
        throw new Error('Upload ended before its declared size')
      await (await state.sink).close()
      streams.delete(stream)
      state.signal?.removeEventListener('abort', state.cancel!)
      state.resolve({
        assetId: state.upload.assetId,
        path: state.upload.path,
        name: state.upload.name,
        mime: state.upload.mime,
        size: state.upload.size,
      })
    } catch (error) {
      fail(state, asError(error))
    }
  }

  const abort = (stream: number, message: string) => {
    const state = streams.get(stream)
    if (state) fail(state, new Error(message))
  }

  const fail = (state: UploadState, error: Error) => {
    if (!streams.has(state.upload.stream)) return
    streams.delete(state.upload.stream)
    state.signal?.removeEventListener('abort', state.cancel!)
    state.reject(error)
    void state.sink.then((sink) => sink.abort()).catch(() => undefined)
    void remove(state.upload.path).catch(() => undefined)
  }

  return {
    register,
    write,
    end,
    abort,
    has: (stream: number) => streams.has(stream),
  }
}

const asError = (error: unknown) =>
  error instanceof Error ? error : new Error('Upload failed')
