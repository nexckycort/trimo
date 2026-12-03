import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button, ButtonText } from '@/components/ui/button'
import { DialogFooter, DialogSurface } from '@/components/ui/dialog'
import { createFormatBytes } from '@/export/format-bytes'
import { locale, strings } from '@/i18n/strings'
import { ArchiveProgress } from './archive-progress'
import type { useShareProject } from './use-share-project'

const formatBytes = createFormatBytes(locale)

type Sharing = ReturnType<typeof useShareProject>

export function ShareProjectDialogs({ sharing }: { sharing: Sharing }) {
  return (
    <>
      <LargeProjectDialog sharing={sharing} />
      <PackingDialog sharing={sharing} />
      <ShareFailedDialog sharing={sharing} />
    </>
  )
}

function LargeProjectDialog({ sharing }: { sharing: Sharing }) {
  const phase = sharing.phase
  const prepared = phase.tag === 'ConfirmLarge' ? phase.prepared : null
  return (
    <AlertDialog
      open={prepared !== null}
      onOpenChange={(open) => {
        if (!open) sharing.dismiss()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{strings.projectFile.largeTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {strings.projectFile.largeMessage(
              formatBytes(prepared?.bytes ?? 0)
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </AlertDialogCancel>
          <AlertDialogAction
            onPress={() => {
              if (prepared) void sharing.pack(prepared)
            }}
          >
            <ButtonText>{strings.projectFile.shareAnyway}</ButtonText>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function PackingDialog({ sharing }: { sharing: Sharing }) {
  return (
    <DialogSurface
      open={sharing.phase.tag === 'Packing'}
      onRequestClose={sharing.cancel}
    >
      <ArchiveProgress label={strings.projectFile.packing} />
      <DialogFooter>
        <Button variant='outline' onPress={sharing.cancel}>
          <ButtonText>{strings.common.cancel}</ButtonText>
        </Button>
      </DialogFooter>
    </DialogSurface>
  )
}

function ShareFailedDialog({ sharing }: { sharing: Sharing }) {
  const phase = sharing.phase
  return (
    <AlertDialog
      open={phase.tag === 'Failed'}
      onOpenChange={(open) => {
        if (!open) sharing.dismiss()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{strings.projectFile.shareFailed}</AlertDialogTitle>
          <AlertDialogDescription>
            {phase.tag === 'Failed' ? phase.message : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction>
            <ButtonText>{strings.common.close}</ButtonText>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
