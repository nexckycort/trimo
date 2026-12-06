import type { EngineOverlay, EngineSegment, TransitionKind } from '@trimo/core'

export type VideoLayer = {
  kind: 'video'
  frame: VideoFrame | undefined
  aspect: number
  rotation: number
}

export type ImageLayer = {
  kind: 'image'
  texture: GPUTexture
  group: GPUBindGroup
  aspect: number
  bytes: number
}

export type Layer = VideoLayer | ImageLayer

export type MainLayer = {
  picture: Layer | undefined
  segment: EngineSegment | undefined
}

export type OverlayLayer = {
  picture: Layer | undefined
  overlay: EngineOverlay | undefined
  matte: VideoFrame | undefined
}

export type ComposeFrame = {
  timeUs: number
  main: MainLayer[]
  mainCount: number
  transition: TransitionKind | null
  progress: number
  overlays: OverlayLayer[]
  overlayCount: number
}

export const createComposeFrame = (): ComposeFrame => ({
  timeUs: 0,
  main: [
    { picture: undefined, segment: undefined },
    { picture: undefined, segment: undefined },
  ],
  mainCount: 0,
  transition: null,
  progress: 0,
  overlays: [],
  overlayCount: 0,
})

export const overlaySlot = (frame: ComposeFrame, index: number) => {
  frame.overlays[index] ??= {
    picture: undefined,
    overlay: undefined,
    matte: undefined,
  }
  return frame.overlays[index]
}
