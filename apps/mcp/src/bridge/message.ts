import type { RawData } from 'ws'

export const messageText = (data: RawData) =>
  Array.isArray(data)
    ? Buffer.concat(data).toString()
    : data instanceof ArrayBuffer
      ? Buffer.from(new Uint8Array(data)).toString()
      : data.toString()

export const parseMessage = (data: RawData): unknown => {
  try {
    return JSON.parse(messageText(data)) as unknown
  } catch {
    return undefined
  }
}
