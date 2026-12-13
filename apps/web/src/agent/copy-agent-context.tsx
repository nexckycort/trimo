import { toast } from 'sonner'
import ContentCopyIcon from '~icons/material-symbols/content-copy-outline'
import { Button } from '@/components/ui/button'
import { currentSelection, editorStore } from '@/editor/editor-store'
import { playheadUs } from '@/editor/playback'
import { strings } from '@/i18n/strings'
import { currentRevision } from './revision'

export function CopyAgentContext() {
  const copy = strings.webAgent
  return (
    <Button
      variant='ghost'
      size='icon'
      aria-label={copy.copyContext}
      title={copy.copyContext}
      onClick={copyContext}
    >
      <ContentCopyIcon />
    </Button>
  )
}

function copyContext() {
  const state = editorStore.state
  const project = state.history.present
  if (!project.id) return
  void navigator.clipboard
    .writeText(
      JSON.stringify(
        {
          project: { id: project.id, name: project.name },
          revision: currentRevision(),
          selection: currentSelection(state),
          playheadUs: playheadUs(),
        },
        null,
        2
      )
    )
    .then(
      () => toast.success(strings.webAgent.contextCopied),
      () => toast.error(strings.webAgent.contextCopyFailed)
    )
}
