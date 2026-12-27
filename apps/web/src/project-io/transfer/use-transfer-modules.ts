import { useEffect, useState } from 'react'
import { strings } from '@/i18n/strings'

export function useTransferModules<T>(open: boolean, load: () => Promise<T>) {
  const [session, setSession] = useState<
    { modules: T; controller: AbortController } | 'Failed' | null
  >(null)
  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    void load().then(
      (modules) => {
        if (!controller.signal.aborted) setSession({ modules, controller })
      },
      () => {
        if (!controller.signal.aborted) setSession('Failed')
      }
    )
    return () => {
      controller.abort()
    }
  }, [open, load])
  const active = session && session !== 'Failed' ? session : null
  return {
    modules: active?.modules,
    signal: active?.controller.signal,
    failed: session === 'Failed',
    close: () => {
      active?.controller.abort()
      setSession(null)
    },
  }
}

export const connectionError = (tag: string) => {
  if (tag === 'BadCode') return strings.transfer.badCode
  if (tag === 'WrongCode') return strings.transfer.wrongCode
  if (tag === 'Locked') return strings.transfer.locked
  if (tag === 'PermissionDenied') return strings.transfer.permissionDenied
  if (tag === 'Incompatible') return strings.transfer.tooOld
  return strings.transfer.unreachable
}
