import { LARGE_ARCHIVE_BYTES } from '@trimo/core'
import { useState } from 'react'
import { TrimoEngine } from 'trimo-engine'
import { strings } from '@/i18n/strings'
import { type ArchiveFailure, archiveFailure } from './archive-errors'
import {
  packProject,
  type PreparedShare,
  prepareShare,
  shareArchive,
} from './share-project'

export type SharePhase =
  | { tag: 'Idle' }
  | { tag: 'ConfirmLarge'; prepared: PreparedShare }
  | { tag: 'Packing' }
  | { tag: 'Failed'; message: string }

export const useShareProject = () => {
  const [phase, setPhase] = useState<SharePhase>({ tag: 'Idle' })

  const pack = async (prepared: PreparedShare) => {
    setPhase({ tag: 'Packing' })
    const packed = await packProject(prepared).then(
      (uri) => ({ _tag: 'Packed' as const, uri }),
      archiveFailure
    )
    if (packed._tag !== 'Packed') {
      setPhase(failurePhase(packed))
      return
    }
    setPhase({ tag: 'Idle' })
    await shareArchive(packed.uri).catch((error: unknown) =>
      setPhase(failurePhase(archiveFailure(error)))
    )
  }

  const start = async (id: string) => {
    const prepared = await prepareShare(id)
    if (!prepared) {
      setPhase({ tag: 'Failed', message: strings.editor.corrupt })
      return
    }
    if (prepared.bytes > LARGE_ARCHIVE_BYTES) {
      setPhase({ tag: 'ConfirmLarge', prepared })
      return
    }
    await pack(prepared)
  }

  return {
    phase,
    start,
    pack,
    cancel: () => void TrimoEngine.cancelArchive(),
    dismiss: () => setPhase({ tag: 'Idle' }),
  }
}

const failurePhase = (failure: ArchiveFailure): SharePhase => {
  if (failure._tag === 'Cancelled') return { tag: 'Idle' }
  if (failure._tag === 'NoSpace')
    return { tag: 'Failed', message: strings.projectFile.noSpace }
  return {
    tag: 'Failed',
    message: failure._tag === 'Failed' ? strings.projectFile.shareError : '',
  }
}
