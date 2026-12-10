import { HEVCDecoder } from '@hevcjs/core/decoder'
import { packetToAnnexB, packFrame } from './frames.ts'

export type Init = {
  wasmGlueUrl: string
  wasmBinaryUrl: string
  nalLengthSize: number
  parameterSets: Uint8Array | null
  i420p10: boolean
}

// Structural instead of DedicatedWorkerGlobalScope: the worker file is also
// typechecked from contexts without the WebWorker lib.
declare const self: {
  postMessage(message: unknown, transfer?: Transferable[]): void
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent) => void
  ): void
  importScripts(...urls: string[]): void
  close(): void
}

const post = (message: unknown, transfer: Transferable[] = []) =>
  self.postMessage(message, transfer)

const fail = (error: unknown) =>
  post({
    type: 'error',
    message: error instanceof Error ? error.message : String(error),
  })

const state: {
  decoder: HEVCDecoder | null
  nalLengthSize: number
  i420p10: boolean
} = { decoder: null, nalLengthSize: 0, i420p10: true }

const packAll = (frames: ReturnType<HEVCDecoder['drain']>) =>
  frames.map((frame) => packFrame(frame, state.i420p10))

self.addEventListener(
  'message',
  ({
    data: message,
  }: MessageEvent<
    | ({ type: 'init' } & Init)
    | { type: 'decode'; data: ArrayBuffer }
    | { type: 'flush' }
    | { type: 'discard' }
    | { type: 'close' }
  >) => {
    try {
      if (message.type === 'init') {
        // The Emscripten glue registers HEVCDecoderModule globally, which
        // keeps the wasm load off a dynamic import classic workers cannot run.
        self.importScripts(message.wasmGlueUrl)
        void HEVCDecoder.create({
          wasmBinaryUrl: message.wasmBinaryUrl,
        }).then((decoder) => {
          state.decoder = decoder
          state.nalLengthSize = message.nalLengthSize
          state.i420p10 = message.i420p10
          if (message.parameterSets) decoder.feed(message.parameterSets)
          post({ type: 'ready' })
        }, fail)
        return
      }
      const decoder = state.decoder
      if (!decoder) throw new Error('The HEVC decoder is not initialized')
      if (message.type === 'decode') {
        decoder.feed(
          packetToAnnexB(new Uint8Array(message.data), state.nalLengthSize)
        )
        const suppressed = decoder.takeSuppressedPictures()
        const frames = packAll(decoder.drain())
        post({ type: 'output', frames, suppressed })
        return
      }
      if (message.type === 'flush') {
        post({ type: 'flushed', frames: packAll(decoder.flush()) })
        return
      }
      if (message.type === 'discard') {
        decoder.flush()
        post({ type: 'discarded' })
        return
      }
      if (message.type === 'close') {
        decoder.destroy()
        state.decoder = null
        self.close()
      }
    } catch (error) {
      fail(error)
    }
  }
)
