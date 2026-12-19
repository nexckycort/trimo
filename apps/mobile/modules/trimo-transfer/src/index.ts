import { requireOptionalNativeModule, type EventSubscription } from 'expo'
import type {
  TransferAddress,
  TransferEvents,
  TransferStartOptions,
  VideoDecoder,
} from './trimo-transfer.types'

export type {
  TransferAddress,
  TransferEvents,
  TransferProgressEvent,
  TransferRequestEvent,
  TransferStartOptions,
  VideoDecoder,
} from './trimo-transfer.types'

type TrimoTransferModule = {
  start(options: TransferStartOptions): Promise<TransferAddress>
  stop(): Promise<void>
  serveFile(
    key: string,
    uri: string,
    contentType: string,
    downloadName: string | null
  ): void
  acceptFile(key: string, uri: string, bytes: number): void
  removeFiles(prefix: string): void
  respond(id: string, status: number, body: string): void
  videoDecoders(): Promise<VideoDecoder[]>
  addListener<EventName extends keyof TransferEvents>(
    eventName: EventName,
    listener: TransferEvents[EventName]
  ): EventSubscription
}

const unsupported = () =>
  Object.assign(new Error('Wi-Fi transfer is unavailable on this platform'), {
    code: 'Unsupported',
  })
const nativeModule =
  requireOptionalNativeModule<TrimoTransferModule>('TrimoTransfer')

const unsupportedModule = {
  start: () =>
    Promise.reject(Object.assign(unsupported(), { code: 'Unsupported' })),
  stop: async () => {},
  serveFile: () => {},
  acceptFile: () => {},
  removeFiles: () => {},
  respond: () => {},
  videoDecoders: () => Promise.reject(unsupported()),
  addListener: <EventName extends keyof TransferEvents>(
    _eventName: EventName,
    _listener: TransferEvents[EventName]
  ) => ({ remove: () => {} }),
}

export const TrimoTransfer: TrimoTransferModule =
  nativeModule ?? unsupportedModule
