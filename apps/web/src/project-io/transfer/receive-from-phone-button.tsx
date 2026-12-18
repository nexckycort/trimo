import { useNavigate } from '@tanstack/react-router'
import type { TransferInfo } from '@trimo/core'
import { useReducer, useState } from 'react'
import ArrowDownwardIcon from '~icons/material-symbols/arrow-downward'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { strings } from '@/i18n/strings'
import type { Phone } from './phone-client'
import type { ReceiveResult } from './receive-from-phone'
import {
  CodeEntryStep,
  ConnectingStep,
  TransferDialogFrame,
  TransferFailureStep,
  TransferProgressStep,
} from './transfer-dialog'
import { groupTransferCode } from './transfer-plan'

type ReceivePhase =
  | { tag: 'Code'; code: string; error?: string }
  | { tag: 'Connecting'; code: string }
  | {
      tag: 'Receiving'
      code: string
      phone: Phone
      info: TransferInfo
      controller: AbortController
      bytes: number
      total: number
    }
  | {
      tag: 'Result'
      code: string
      phone?: Phone
      info?: TransferInfo
      result: ReceiveResult
    }

type ReceiveAction =
  | { tag: 'Set'; phase: ReceivePhase }
  | { tag: 'Code'; value: string }
  | { tag: 'Error'; message: string }
  | { tag: 'Progress'; bytes: number; total: number }

const initialPhase: ReceivePhase = { tag: 'Code', code: '' }

export function ReceiveFromPhoneButton() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [modules, setModules] = useState<Awaited<
    ReturnType<typeof loadModules>
  > | null>(null)
  const [phase, dispatch] = useReducer(receiveReducer, initialPhase)
  const updateOpen = (next: boolean) => {
    setOpen(next)
    if (next) void loadModules().then(setModules)
    if (!next) {
      if (phase.tag === 'Receiving') phase.controller.abort()
      dispatch({ tag: 'Set', phase: initialPhase })
    }
  }
  const runReceive = async (phone: Phone, info: TransferInfo, code: string) => {
    if (!modules) return
    const controller = new AbortController()
    dispatch({
      tag: 'Set',
      phase: {
        tag: 'Receiving',
        phone,
        info,
        code,
        controller,
        bytes: 0,
        total: 0,
      },
    })
    const result = await modules.receive
      .receiveFromPhone(
        phone,
        info,
        (progress) => dispatch({ tag: 'Progress', ...progress }),
        controller.signal
      )
      .catch((): ReceiveResult => ({ _tag: 'Interrupted' }))
    if (result._tag === 'Ok') {
      updateOpen(false)
      void navigate({
        to: '/editor/$projectId',
        params: { projectId: result.id },
      })
      return
    }
    dispatch({
      tag: 'Set',
      phase: { tag: 'Result', code, phone, info, result },
    })
  }
  const connectCode = async (code: string) => {
    if (!modules) return
    dispatch({ tag: 'Set', phase: { tag: 'Connecting', code } })
    const connected = await modules.client.connectPhone(code)
    if (connected._tag !== 'Ok') {
      dispatch({ tag: 'Error', message: connectionError(connected._tag) })
      return
    }
    await runReceive(connected.phone, connected.info, code)
  }
  const submitCode = () => {
    if (phase.tag === 'Code') void connectCode(phase.code)
  }
  const retry = () => {
    if (phase.tag !== 'Result') return
    if (phase.phone && phase.info) {
      void runReceive(phase.phone, phase.info, phase.code)
      return
    }
    void connectCode(phase.code)
  }
  const title = strings.transfer.receive
  return (
    <Dialog open={open} onOpenChange={updateOpen}>
      <Button variant='ghost' onClick={() => updateOpen(true)}>
        <ArrowDownwardIcon />
        {title}
      </Button>
      {open ? (
        <TransferDialogFrame
          title={title}
          description={strings.transfer.receiveHint}
        >
          {phase.tag === 'Code' ? (
            <CodeEntryStep
              hint={strings.transfer.receiveHint}
              value={phase.code}
              {...(phase.error && { error: phase.error })}
              disabled={!modules}
              onChange={(value) =>
                dispatch({ tag: 'Code', value: groupTransferCode(value) })
              }
              onSubmit={submitCode}
            />
          ) : null}
          {phase.tag === 'Connecting' ? (
            <ConnectingStep label={strings.transfer.connecting} />
          ) : null}
          {phase.tag === 'Receiving' ? (
            <TransferProgressStep
              bytes={phase.bytes}
              total={phase.total}
              onCancel={() => phase.controller.abort()}
            />
          ) : null}
          {phase.tag === 'Result' ? (
            <TransferFailureStep
              message={receiveError(phase.result)}
              {...(phase.result._tag === 'Interrupted' && { onRetry: retry })}
              onClose={() => updateOpen(false)}
            />
          ) : null}
        </TransferDialogFrame>
      ) : null}
    </Dialog>
  )
}

const receiveReducer = (
  state: ReceivePhase,
  action: ReceiveAction
): ReceivePhase => {
  if (action.tag === 'Set') return action.phase
  if (action.tag === 'Code') return { tag: 'Code', code: action.value }
  if (action.tag === 'Error' && state.tag === 'Connecting')
    return { tag: 'Code', code: state.code, error: action.message }
  if (action.tag === 'Progress' && state.tag === 'Receiving')
    return { ...state, bytes: action.bytes, total: action.total }
  return state
}

const connectionError = (tag: string) => {
  if (tag === 'BadCode') return strings.transfer.badCode
  if (tag === 'WrongCode') return strings.transfer.wrongCode
  if (tag === 'Locked') return strings.transfer.locked
  if (tag === 'PermissionDenied') return strings.transfer.permissionDenied
  if (tag === 'Incompatible') return strings.transfer.tooOld
  return strings.transfer.unreachable
}

const receiveError = (result: ReceiveResult) => {
  if (result._tag === 'NothingOffered') return strings.transfer.nothingOffered
  if (result._tag === 'Interrupted') return strings.transfer.interrupted
  if (result._tag === 'NoSpace') return strings.archive.noSpace
  if (result._tag === 'FromNewerVersion')
    return strings.archive.fromNewerVersion
  if (result._tag === 'Corrupt') return strings.archive.corrupt
  if (result._tag === 'NotAProject') return strings.archive.notAProject
  return strings.archive.importFailed
}

const loadModules = async () => {
  const [client, receive] = await Promise.all([
    import('./phone-client'),
    import('./receive-from-phone'),
  ])
  return { client, receive }
}
