import type { TransferFile } from '@trimo/core'
import { useEffect, useReducer, useState } from 'react'
import ArrowUpwardIcon from '~icons/material-symbols/arrow-upward'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { strings } from '@/i18n/strings'
import type { Phone } from './phone-client'
import type {
  PrepareSendResult,
  PreparedSend,
  SendToPhoneResult,
} from './send-to-phone'
import {
  CodeEntryStep,
  ConnectingStep,
  DecoderWarningStep,
  TransferDialogFrame,
  TransferFailureStep,
  TransferProgressStep,
  TransferSuccessStep,
} from './transfer-dialog'
import { groupTransferCode } from './transfer-plan'

type SendPhase =
  | { tag: 'Code'; code: string; error?: string }
  | { tag: 'Connecting'; code: string }
  | { tag: 'Preparing'; code: string; phone: Phone }
  | {
      tag: 'Warning'
      code: string
      phone: Phone
      prepared: PreparedSend
      files: TransferFile[]
    }
  | {
      tag: 'Sending'
      code: string
      phone: Phone
      prepared: PreparedSend
      controller: AbortController
      bytes: number
      total: number
    }
  | {
      tag: 'Result'
      code: string
      result: SendToPhoneResult
      phone?: Phone
      prepared?: PreparedSend
    }

type SendAction =
  | { tag: 'Set'; phase: SendPhase }
  | { tag: 'Code'; value: string }
  | { tag: 'Error'; message: string }
  | { tag: 'Progress'; bytes: number; total: number }

const initialPhase: SendPhase = { tag: 'Code', code: '' }

export function SendToPhoneButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant='outline' onClick={() => setOpen(true)}>
        <ArrowUpwardIcon />
        {strings.transfer.send}
      </Button>
      <SendToPhoneDialog
        projectId={projectId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

export function SendToPhoneDialog({
  projectId,
  open,
  onOpenChange,
}: {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [modules, setModules] = useState<Awaited<
    ReturnType<typeof loadModules>
  > | null>(null)
  const [phase, dispatch] = useReducer(sendReducer, initialPhase)
  useEffect(() => {
    if (open) void loadModules().then(setModules, () => setModules(null))
  }, [open])
  const updateOpen = (next: boolean) => {
    onOpenChange(next)
    if (!next) {
      if (phase.tag === 'Sending') phase.controller.abort()
      dispatch({ tag: 'Set', phase: initialPhase })
    }
  }
  const runSend = async (
    phone: Phone,
    prepared: PreparedSend,
    code: string
  ) => {
    if (!modules) return
    const controller = new AbortController()
    dispatch({
      tag: 'Set',
      phase: {
        tag: 'Sending',
        code,
        phone,
        prepared,
        controller,
        bytes: 0,
        total: 0,
      },
    })
    const result = await modules.send
      .sendToPhone(
        phone,
        prepared,
        (progress) => dispatch({ tag: 'Progress', ...progress }),
        controller.signal
      )
      .catch((): SendToPhoneResult => ({ _tag: 'Interrupted' }))
    dispatch({
      tag: 'Set',
      phase: { tag: 'Result', code, phone, prepared, result },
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
    dispatch({
      tag: 'Set',
      phase: { tag: 'Preparing', code, phone: connected.phone },
    })
    const prepared = await modules.send
      .prepareSend(projectId)
      .catch((): PrepareSendResult => ({ _tag: 'Failed' }))
    if (prepared._tag !== 'Ok') {
      dispatch({
        tag: 'Set',
        phase: { tag: 'Result', code, result: { _tag: 'Failed' } },
      })
      return
    }
    const compatibility = modules.send.checkSend(
      prepared.prepared.manifest,
      connected.info
    )
    if (compatibility._tag === 'FromNewerVersion') {
      dispatch({
        tag: 'Set',
        phase: {
          tag: 'Result',
          code,
          phone: connected.phone,
          prepared: prepared.prepared,
          result: compatibility,
        },
      })
      return
    }
    if (compatibility.undecodable.length > 0) {
      dispatch({
        tag: 'Set',
        phase: {
          tag: 'Warning',
          code,
          phone: connected.phone,
          prepared: prepared.prepared,
          files: compatibility.undecodable,
        },
      })
      return
    }
    await runSend(connected.phone, prepared.prepared, code)
  }
  const submitCode = () => {
    if (phase.tag === 'Code') void connectCode(phase.code)
  }
  const retry = () => {
    if (phase.tag === 'Result' && phase.phone && phase.prepared)
      void runSend(phase.phone, phase.prepared, phase.code)
  }
  const title = strings.transfer.send
  return (
    <Dialog open={open} onOpenChange={updateOpen}>
      {open ? (
        <TransferDialogFrame
          title={title}
          description={strings.transfer.sendHint}
        >
          {phase.tag === 'Code' ? (
            <CodeEntryStep
              hint={strings.transfer.sendHint}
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
          {phase.tag === 'Preparing' ? (
            <ConnectingStep label={strings.transfer.preparing} />
          ) : null}
          {phase.tag === 'Warning' ? (
            <DecoderWarningStep
              files={phase.files}
              onSend={() =>
                void runSend(phase.phone, phase.prepared, phase.code)
              }
              onCancel={() =>
                dispatch({
                  tag: 'Set',
                  phase: { tag: 'Code', code: phase.code },
                })
              }
            />
          ) : null}
          {phase.tag === 'Sending' ? (
            <TransferProgressStep
              bytes={phase.bytes}
              total={phase.total}
              onCancel={() => phase.controller.abort()}
            />
          ) : null}
          {phase.tag === 'Result' ? (
            phase.result._tag === 'Ok' ? (
              <TransferSuccessStep
                message={strings.transfer.sent}
                onClose={() => updateOpen(false)}
              />
            ) : (
              <TransferFailureStep
                message={sendError(phase.result)}
                {...(phase.result._tag === 'Interrupted' && {
                  onRetry: retry,
                })}
                onClose={() => updateOpen(false)}
              />
            )
          ) : null}
        </TransferDialogFrame>
      ) : null}
    </Dialog>
  )
}

const sendReducer = (state: SendPhase, action: SendAction): SendPhase => {
  if (action.tag === 'Set') return action.phase
  if (action.tag === 'Code') return { tag: 'Code', code: action.value }
  if (action.tag === 'Error' && state.tag === 'Connecting')
    return { tag: 'Code', code: state.code, error: action.message }
  if (action.tag === 'Progress' && state.tag === 'Sending')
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

const sendError = (result: SendToPhoneResult) => {
  if (result._tag === 'NoSpace') return strings.transfer.noSpacePhone
  if (result._tag === 'FromNewerVersion') return strings.transfer.updatePhone
  if (result._tag === 'Busy') return strings.transfer.busy
  if (result._tag === 'Interrupted') return strings.transfer.interrupted
  if (result._tag === 'Corrupt') return strings.archive.corrupt
  return strings.archive.exportFailed
}

const loadModules = async () => {
  const [client, send] = await Promise.all([
    import('./phone-client'),
    import('./send-to-phone'),
  ])
  return { client, send }
}
