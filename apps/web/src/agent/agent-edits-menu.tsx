import { useSelector } from '@tanstack/react-store'
import HistoryIcon from '~icons/material-symbols/history'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  canRevertAgentBatch,
  editorStore,
  revertAgentBatch,
} from '@/editor/editor-store'
import { strings } from '@/i18n/strings'

export function AgentEditsMenu() {
  const batches = useSelector(editorStore, (current) => current.agentBatches)
  const copy = strings.webAgent
  if (batches.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          aria-label={copy.agentEdits}
          title={copy.agentEdits}
        >
          <HistoryIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-72'>
        <DropdownMenuLabel>{copy.recentBatches}</DropdownMenuLabel>
        {batches.map((batch) => {
          const status = canRevertAgentBatch(batch)
          return (
            <div key={batch.id}>
              <DropdownMenuItem
                disabled={!status.allowed}
                onSelect={() => revertAgentBatch(batch.id)}
              >
                <span className='min-w-0 flex-1 truncate'>
                  {copy.batchLabel(batch.edits)} ·{' '}
                  {new Date(batch.at).toLocaleTimeString()}
                </span>
                <span className='text-muted-foreground'>{copy.revert}</span>
              </DropdownMenuItem>
              {!status.allowed && !batch.reverted && (
                <p className='px-2 pb-1 text-xs text-muted-foreground'>
                  {copy.revertBlocked}
                </p>
              )}
            </div>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
