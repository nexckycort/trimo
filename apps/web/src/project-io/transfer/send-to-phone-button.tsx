import type { Project, TransferFile, TransferInfo } from '@trimo/core'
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

export function SendToPhoneButton({
  readProject,
}: {
  readProject: () => Promise<Project | null>
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant='outline' onClick={() => setOpen(true)}>
        <ArrowUpwardIcon />
        {strings.transfer.send}
      </Button>
      <SendToPhoneDialog
        readProject={readProject}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

export function SendToPhoneDialog({
  readProject,
  open,
  onOpenChange,
}: {
  readProject: () => Promise<Project | null>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [modules, setModules] = useState<SendModules | null>(null)
  const [phase, dispatch] = useReducer(sendReducer, initialPhase)
  useEffect(() => {
    if (open) void loadModules().then(setModules, () => setModules(null))
  }, [open])
  const updateOpen = (next: boolean) => {
    onOpenChange(next)
    if (next) return
    if (phase.tag === 'Sending') phase.controller.abort()
    dispatch({ tag: 'Set', phase: initialPhase })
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
    const planned = await planSend(
      modules,
      readProject,
      code,
      connected.phone,
      connected.info
    )
    if (planned.tag === 'Send') {
      await runSend(connected.phone, planned.prepared, code)
      return
    }
    dispatch({ tag: 'Set', phase: planned })
  }
  return (
    <Dialog open={open} onOpenChange={updateOpen}>
      {open ? (
        <TransferDialogFrame
          title={strings.transfer.send}
          description={strings.transfer.sendHint}
        >
          <SendStep
            phase={phase}
            ready={modules !== null}
            dispatch={dispatch}
            onConnect={(code) => void connectCode(code)}
            onSend={(phone, prepared, code) =>
              void runSend(phone, prepared, code)
            }
            onClose={() => updateOpen(false)}
          />
        </TransferDialogFrame>
      ) : null}
    </Dialog>
  )
}

function SendStep({
  phase,
  ready,
  dispatch,
  onConnect,
  onSend,
  onClose,
}: {
  phase: SendPhase
  ready: boolean
  dispatch: (action: SendAction) => void
  onConnect: (code: string) => void
  onSend: (phone: Phone, prepared: PreparedSend, code: string) => void
  onClose: () => void
}) {
  if (phase.tag === 'Code')
    return (
      <CodeEntryStep
        hint={strings.transfer.sendHint}
        value={phase.code}
        {...(phase.error && { error: phase.error })}
        disabled={!ready}
        onChange={(value) =>
          dispatch({ tag: 'Code', value: groupTransferCode(value) })
        }
        onSubmit={() => onConnect(phase.code)}
      />
    )
  if (phase.tag === 'Connecting')
    return <ConnectingStep label={strings.transfer.connecting} />
  if (phase.tag === 'Preparing')
    return <ConnectingStep label={strings.transfer.preparing} />
  if (phase.tag === 'Warning')
    return (
      <DecoderWarningStep
        files={phase.files}
        onSend={() => onSend(phase.phone, phase.prepared, phase.code)}
        onCancel={() =>
          dispatch({ tag: 'Set', phase: { tag: 'Code', code: phase.code } })
        }
      />
    )
  if (phase.tag === 'Sending')
    return (
      <TransferProgressStep
        bytes={phase.bytes}
        total={phase.total}
        onCancel={() => phase.controller.abort()}
      />
    )
  if (phase.result._tag === 'Ok')
    return (
      <TransferSuccessStep message={strings.transfer.sent} onClose={onClose} />
    )
  const phone = phase.phone
  const prepared = phase.prepared
  return (
    <TransferFailureStep
      message={sendError(phase.result)}
      {...(phase.result._tag === 'Interrupted' &&
        phone &&
        prepared && { onRetry: () => onSend(phone, prepared, phase.code) })}
      onClose={onClose}
    />
  )
}

const planSend = async (
  modules: SendModules,
  readProject: () => Promise<Project | null>,
  code: string,
  phone: Phone,
  info: TransferInfo
): Promise<SendPhase | { tag: 'Send'; prepared: PreparedSend }> => {
  const prepared = await readProject()
    .then((project): PrepareSendResult | Promise<PrepareSendResult> =>
      project ? modules.send.prepareSend(project) : { _tag: 'Failed' }
    )
    .catch((): PrepareSendResult => ({ _tag: 'Failed' }))
  if (prepared._tag !== 'Ok')
    return { tag: 'Result', code, result: { _tag: 'Failed' } }
  const compatibility = modules.send.checkSend(prepared.prepared.manifest, info)
  if (compatibility._tag === 'FromNewerVersion')
    return {
      tag: 'Result',
      code,
      phone,
      prepared: prepared.prepared,
      result: compatibility,
    }
  if (compatibility.undecodable.length === 0)
    return { tag: 'Send', prepared: prepared.prepared }
  return {
    tag: 'Warning',
    code,
    phone,
    prepared: prepared.prepared,
    files: compatibility.undecodable,
  }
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

type SendModules = Awaited<ReturnType<typeof loadModules>>

const loadModules = async () => {
  const [client, send] = await Promise.all([
    import('./phone-client'),
    import('./send-to-phone'),
  ])
  return { client, send }
}
