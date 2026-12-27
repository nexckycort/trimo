import type { RawData } from 'ws'

export const rawBuffer = (data: RawData) =>
  Array.isArray(data)
    ? Buffer.concat(data)
    : data instanceof ArrayBuffer
      ? Buffer.from(data)
      : ArrayBuffer.isView(data)
        ? Buffer.from(data.buffer, data.byteOffset, data.byteLength)
        : Buffer.from(data)
export const messageText = (data: RawData) => rawBuffer(data).toString()

export const parseMessage = (data: RawData): unknown => {
  try {
    return JSON.parse(messageText(data)) as unknown
  } catch {
    return undefined
  }
}
