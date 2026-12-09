import { useRouter } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { useEffect } from 'react'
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
      <AlertDialog
        open={consent}
        onOpenChange={(open) => {
          if (!open && agentStore.state.status === 'consent')
            setAgentState({ status: 'idle', pairing: null })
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
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.webProjects.cancel}</AlertDialogCancel>
            <Button
              type='button'
              onClick={() => {
                if (state.pairing)
                  void connect(state.pairing, { allowPrompt: true })
              }}
            >
              {copy.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
          {connectionAction(state.status, state.pairing, copy)}
        </aside>
      )}
    </>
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
