import { useRouter } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { READ_AGENT_ACCESS, type AgentAccess } from '@trimo/agent/access'
import { useEffect, useState } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { agentStore, setAgentState } from './agent-store'
import {
  canReconnect,
  connect,
  connectSavedPairing,
  disconnect,
  updateAgentAccess,
} from './connection'
import { bindNavigation } from './navigation'

const statusTone = {
  resume: 'bg-muted-foreground',
  connecting: 'bg-primary',
  connected: 'bg-primary',
  reconnecting: 'bg-primary',
  blocked: 'bg-destructive',
  replaced: 'bg-muted-foreground',
  ended: 'bg-muted-foreground',
} as const

export default function AgentPanel() {
  const router = useRouter()
  const state = useSelector(agentStore, (current) => current)
  const copy = strings.webAgent
  const consent = state.status === 'consent'
  const label =
    state.status === 'resume'
      ? copy.reconnect
      : state.status === 'idle' || state.status === 'consent'
        ? ''
        : copy[state.status]

  useEffectNavigation(router)

  return (
    <>
      {consent && <AgentConsent />}
      {state.status !== 'idle' && state.status !== 'consent' && (
        <aside className='fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-lg'>
          <span
            aria-hidden='true'
            className={`size-2 shrink-0 rounded-full ${statusTone[state.status]}`}
          />
          <div className='min-w-0 flex-1'>
            <p className='text-sm font-medium'>{label}</p>
            {state.activity && (
              <div className='mt-1 min-w-36'>
                <p className='truncate text-xs text-muted-foreground'>
                  {state.activity.label}
                </p>
                {state.activity.fraction !== null && (
                  <div
                    aria-label={state.activity.label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(state.activity.fraction * 100)}
                    className='mt-1 h-1 overflow-hidden rounded-full bg-muted-foreground/20'
                    role='progressbar'
                  >
                    <div
                      className='h-full bg-primary transition-[width]'
                      style={{
                        width: `${Math.round(state.activity.fraction * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          {state.status === 'connected' && (
            <AccessFields access={state.access} onChange={updateAgentAccess} />
          )}
          {connectionAction(state.status, state.pairing, copy)}
        </aside>
      )}
    </>
  )
}

function AgentConsent() {
  const [access, setAccess] = useState(READ_AGENT_ACCESS)
  const copy = strings.webAgent
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) setAgentState({ status: 'idle', pairing: null })
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.consentTitle}</AlertDialogTitle>
          <AlertDialogDescription>{copy.consentBody}</AlertDialogDescription>
          <p className='text-sm text-muted-foreground'>
            {copy.consentPermission}
          </p>
        </AlertDialogHeader>
        <AccessFields access={access} onChange={setAccess} />
        <AlertDialogFooter>
          <AlertDialogCancel>{strings.webProjects.cancel}</AlertDialogCancel>
          <Button
            type='button'
            onClick={() => {
              const pairing = agentStore.state.pairing
              if (!pairing) return
              setAgentState({ access })
              void connect(pairing, { allowPrompt: true })
            }}
          >
            {copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function AccessFields({
  access,
  onChange,
}: {
  access: AgentAccess
  onChange: (access: AgentAccess) => void
}) {
  const copy = strings.webAgent
  return (
    <fieldset className='flex flex-col gap-1 text-sm'>
      <legend className='sr-only'>{copy.access}</legend>
      <label className='flex items-center gap-2'>
        <input
          className='accent-primary'
          type='checkbox'
          checked={access.edit}
          onChange={(event) =>
            onChange({ ...access, edit: event.currentTarget.checked })
          }
        />
        {copy.editAccess}
      </label>
      <label className='flex items-center gap-2'>
        <input
          className='accent-primary'
          type='checkbox'
          checked={access.export}
          onChange={(event) =>
            onChange({ ...access, export: event.currentTarget.checked })
          }
        />
        {copy.exportAccess}
      </label>
    </fieldset>
  )
}

const connectionAction = (
  status: string,
  pairing: typeof agentStore.state.pairing,
  copy: typeof strings.webAgent
) => {
  if (!pairing)
    return (
      <Button
        size='sm'
        variant='ghost'
        onClick={() => setAgentState({ status: 'idle', pairing: null })}
      >
        {strings.webProjects.cancel}
      </Button>
    )
  if (status === 'connecting' || status === 'reconnecting') return null
  return (
    <Button
      size='sm'
      variant={status === 'connected' ? 'outline' : 'default'}
      onClick={() => {
        if (status === 'connected') disconnect()
        else if (canReconnect(status)) void connectSavedPairing(true)
      }}
    >
      {status === 'connected' ? copy.disconnect : copy.reconnect}
    </Button>
  )
}

const useEffectNavigation = (router: ReturnType<typeof useRouter>) => {
  useEffect(
    () =>
      bindNavigation({
        openEditor: (projectId) =>
          router.navigate({
            to: '/editor/$projectId',
            params: { projectId },
          }),
        openHome: () => router.navigate({ to: '/' }),
      }),
    [router]
  )
}
