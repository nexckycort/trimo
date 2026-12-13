import type { EditOp } from './ops/index.ts'

type MediaRef = Extract<EditOp, { op: 'add_clip' }>['media']

export const mediaRefs = (ops: readonly EditOp[]): MediaRef[] =>
  ops.flatMap((op) => {
    if (
      op.op === 'add_clip' ||
      op.op === 'replace_media' ||
      op.op === 'add_audio' ||
      op.op === 'add_overlay'
    )
      return [op.media]
    if (op.op === 'add_media') return [...op.media]
    return []
  })
