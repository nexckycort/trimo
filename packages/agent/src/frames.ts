export const CHUNK_BYTES = 1_048_576
export const WINDOW_BYTES = CHUNK_BYTES * 8

export const encodeFrame = (stream: number, payload: Uint8Array) => {
  const frame = new Uint8Array(payload.byteLength + 4)
  new DataView(frame.buffer).setUint32(0, stream)
  frame.set(payload, 4)
  return frame
}

export const decodeFrame = (frame: Uint8Array) => {
  if (frame.byteLength < 4) throw new Error('Frame is shorter than 4 bytes')
  return {
    stream: new DataView(frame.buffer, frame.byteOffset, 4).getUint32(0),
    payload: frame.subarray(4),
  }
}
