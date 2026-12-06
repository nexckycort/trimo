import {
  ImageSegmenter,
  type ImageSegmenterResult,
} from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import { NO_PERSON_FOUND } from './problems.ts'

const MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite'
const MODEL_INTEGRITY = 'sha256-GRrJUprlBu4L7vprLJRaFy2rnQfR6AKikKTkA4ImZYs='
const MIN_COVERAGE = 0.01

export const createPersonSegmenter = async (
  video: boolean,
  signal: AbortSignal
) => {
  const response = await fetch(MODEL, { signal, integrity: MODEL_INTEGRITY })
  if (!response.ok)
    throw new Error(`Could not load SelfieSegmenter: ${response.status}`)
  const modelAssetBuffer = new Uint8Array(await response.arrayBuffer())
  const segmenter = await ImageSegmenter.createFromOptions(
    {
      wasmLoaderPath: new URL(wasmLoaderPath, self.location.href).href,
      wasmBinaryPath: new URL(wasmBinaryPath, self.location.href).href,
    },
    {
      baseOptions: { modelAssetBuffer, delegate: 'CPU' },
      runningMode: video ? 'VIDEO' : 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
      canvas: new OffscreenCanvas(1, 1),
    }
  )
  if (signal.aborted) {
    segmenter.close()
    signal.throwIfAborted()
  }
  const mask = new OffscreenCanvas(1, 1)
  const context = mask.getContext('2d', { alpha: false })
  if (!context) {
    segmenter.close()
    throw new Error('Could not initialize the matte canvas')
  }
  let pixels = context.createImageData(1, 1)
  let found = false

  const draw = (result: ImageSegmenterResult) => {
    const person = result.confidenceMasks?.at(-1)
    if (!person) throw new Error('The segmenter returned no person mask')
    if (pixels.width !== person.width || pixels.height !== person.height) {
      mask.width = person.width
      mask.height = person.height
      pixels = context.createImageData(person.width, person.height)
    }
    const confidence = person.getAsFloat32Array()
    let sum = 0
    for (let index = 0; index < confidence.length; index++) {
      const coverage = confidence[index]!
      const offset = index * 4
      pixels.data[offset] = coverage * 255
      pixels.data[offset + 1] = pixels.data[offset]!
      pixels.data[offset + 2] = pixels.data[offset]!
      pixels.data[offset + 3] = 255
      sum += coverage
    }
    found ||= sum >= MIN_COVERAGE * confidence.length
    context.putImageData(pixels, 0, 0)
  }
  return {
    mask,
    segment(image: OffscreenCanvas, timestampUs: number) {
      if (video) segmenter.segmentForVideo(image, timestampUs / 1_000, draw)
      else segmenter.segment(image, draw)
    },
    requirePerson() {
      if (!found) throw new Error(NO_PERSON_FOUND)
    },
    [Symbol.dispose]() {
      segmenter.close()
    },
  }
}
