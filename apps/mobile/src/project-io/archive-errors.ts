import { CodedError } from 'expo'
import {
  ARCHIVE_CANCELLED,
  ARCHIVE_INVALID,
  ARCHIVE_NO_SPACE,
} from 'trimo-engine'

export type ArchiveFailure =
  | { _tag: 'Cancelled' }
  | { _tag: 'NoSpace' }
  | { _tag: 'NotAProject' }
  | { _tag: 'Failed'; message: string }

export const archiveFailure = (error: unknown): ArchiveFailure => {
  const code = error instanceof CodedError ? error.code : null
  if (code === ARCHIVE_CANCELLED) return { _tag: 'Cancelled' }
  if (code === ARCHIVE_NO_SPACE) return { _tag: 'NoSpace' }
  if (code === ARCHIVE_INVALID) return { _tag: 'NotAProject' }
  return {
    _tag: 'Failed',
    message: error instanceof Error ? error.message : String(error),
  }
}
