export type TransferStartOptions = {
  token: string
  secret: string
  attempts: number
  page: string
  originPatterns: string[]
}

export type TransferAddress = { host: string; port: number }

export type TransferRequestEvent = { id: string; name: string; body: string }

export type TransferProgressEvent = {
  key: string
  direction: 'download' | 'upload'
  bytes: number
  total: number
  done: boolean
}

export type TransferEvents = {
  onRequest: (event: TransferRequestEvent) => void
  onProgress: (event: TransferProgressEvent) => void
  onLocked: (event: Record<string, never>) => void
}

export type VideoDecoder = {
  codec: string
  maxWidth: number
  maxHeight: number
}
