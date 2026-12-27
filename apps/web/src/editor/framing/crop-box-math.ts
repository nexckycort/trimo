import { type Crop, fitSize, NO_CROP, type CropGrab } from '@trimo/core'

type Size = { width: number; height: number }

type Box = { x: number; y: number; width: number; height: number }

export const uncroppedRect = (frame: Box, source: Size): Box => {
  const fit = fitSize(source, NO_CROP, frame)
  return {
    x: frame.x + (frame.width - fit.width) / 2,
    y: frame.y + (frame.height - fit.height) / 2,
    width: fit.width,
    height: fit.height,
  }
}

export const cropWindow = (rect: Box, crop: Crop): Box => ({
  x: rect.x + crop.left * rect.width,
  y: rect.y + crop.top * rect.height,
  width: rect.width * (1 - crop.left - crop.right),
  height: rect.height * (1 - crop.top - crop.bottom),
})

export const GRAB_CURSORS: Record<CropGrab, string> = {
  move: 'move',
  left: 'ew-resize',
  right: 'ew-resize',
  top: 'ns-resize',
  bottom: 'ns-resize',
  topLeft: 'nwse-resize',
  bottomRight: 'nwse-resize',
  topRight: 'nesw-resize',
  bottomLeft: 'nesw-resize',
}
