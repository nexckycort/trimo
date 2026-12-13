export const GRAPHIC_SIZE = 512

export type GraphicPoint = { x: number; y: number }
export type GraphicShape = { color: string } & (
  | {
      kind: 'rect'
      x: number
      y: number
      width: number
      height: number
      radius: number
    }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | {
      kind: 'ring'
      cx: number
      cy: number
      rx: number
      ry: number
      width: number
    }
  | { kind: 'polygon'; points: readonly GraphicPoint[] }
  | { kind: 'polyline'; width: number; points: readonly GraphicPoint[] }
)
