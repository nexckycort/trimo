import {
  applyClipLook,
  canShareLook,
  type Clip,
  clipLookOf,
  encodeSharedPreset,
  type LookPreset,
  MAX_PRESET_NAME,
  sharedPresetUrl,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import BookmarkAddIcon from '~icons/material-symbols/bookmark-add'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import DeployedCodeIcon from '~icons/material-symbols/deployed-code'
import EditIcon from '~icons/material-symbols/edit'
import LinkIcon from '~icons/material-symbols/link'
import MoreHorizIcon from '~icons/material-symbols/more-horiz'
import ShareIcon from '~icons/material-symbols/share'
import TuneIcon from '~icons/material-symbols/tune'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import { FilterSwatch } from './filter-swatch'
import { presetThumb } from './look-preset-thumb'
import {
  deletePreset,
  renamePreset,
  saveLookPreset,
  useLookPresets,
} from './look-presets-store'
import { presetFromLink } from './shared-preset-link'

type Naming =
  | { mode: 'save' }
  | { mode: 'rename'; preset: LookPreset }
  | { mode: 'link' }

export function LookPresets({ clip }: { clip: Clip }) {
  const presets = useLookPresets()
  const luts = useToolState((state) => state.project.luts)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [deleting, setDeleting] = useState<LookPreset | null>(null)
  const save = async (name: string) => {
    if (naming?.mode === 'rename') void renamePreset(naming.preset.id, name)
    if (
      naming?.mode === 'save' &&
      (await saveLookPreset({
        id: crypto.randomUUID(),
        name,
        ...clipLookOf(clip, luts),
      }))
    )
      toast(strings.filters.presetSaved)
  }
  return (
    <div className='flex flex-col gap-4'>
      {presets.length === 0 ? (
        <Empty className='p-4'>
          <EmptyHeader>
            <EmptyDescription>{strings.filters.presetsEmpty}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul
          aria-label={strings.filters.presets}
          className='grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1'
        >
          {presets.map((preset) => (
            <li key={preset.id}>
              <PresetTile
                preset={preset}
                onApply={() =>
                  edit((project) => applyClipLook(project, clip.id, preset))
                }
                onRename={() => setNaming({ mode: 'rename', preset })}
                onShare={() => void copyLink(preset)}
                onDelete={() => setDeleting(preset)}
              />
            </li>
          ))}
        </ul>
      )}
      <div className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          size='sm'
          onClick={() => setNaming({ mode: 'save' })}
        >
          <BookmarkAddIcon />
          {strings.filters.savePreset}
        </Button>
        <Button
          variant='outline'
          size='sm'
          onClick={() => setNaming({ mode: 'link' })}
        >
          <LinkIcon />
          {strings.webVisual.importPresetLink}
        </Button>
      </div>
      <Dialog
        open={naming !== null}
        onOpenChange={(open) => {
          if (!open) setNaming(null)
        }}
      >
        {naming?.mode === 'link' ? (
          <LinkForm
            onAdd={(link) => {
              const decoded = presetFromLink(link, presets)
              if (decoded._tag !== 'Ok') {
                toast.error(
                  decoded._tag === 'FromNewerVersion'
                    ? strings.filters.presetLinkNewer
                    : strings.filters.presetLinkInvalid
                )
                return
              }
              void saveLookPreset({
                ...decoded.preset,
                id: crypto.randomUUID(),
              }).then((saved) => {
                if (saved)
                  toast(strings.filters.presetImported(decoded.preset.name))
              })
              setNaming(null)
            }}
          />
        ) : null}
        {naming && naming.mode !== 'link' ? (
          <NameForm
            title={
              naming.mode === 'rename'
                ? strings.filters.renamePreset
                : strings.filters.savePreset
            }
            name={
              naming.mode === 'rename'
                ? naming.preset.name
                : strings.filters.defaultPresetName(presets.length + 1)
            }
            onSave={(name) => {
              void save(name)
              setNaming(null)
            }}
          />
        ) : null}
      </Dialog>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {strings.filters.deletePresetConfirm(deleting?.name ?? '')}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) void deletePreset(deleting.id)
              }}
            >
              {strings.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function PresetTile({
  preset,
  onApply,
  onRename,
  onShare,
  onDelete,
}: {
  preset: LookPreset
  onApply: () => void
  onRename: () => void
  onShare: () => void
  onDelete: () => void
}) {
  const thumb = presetThumb(preset)
  return (
    <div className='group relative'>
      <button
        type='button'
        aria-label={preset.name}
        onClick={onApply}
        className='flex w-full min-w-0 flex-col items-center gap-1 rounded-md p-1.5 text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50'
      >
        <span className='relative flex size-10 items-center justify-center overflow-hidden rounded-md bg-muted [&_svg]:size-5'>
          {thumb.kind === 'filter' ? (
            <FilterSwatch kind={thumb.filter} />
          ) : thumb.kind === 'lut' ? (
            <DeployedCodeIcon />
          ) : (
            <TuneIcon />
          )}
        </span>
        <span className='w-full truncate text-center'>{preset.name}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='secondary'
            size='icon'
            aria-label={strings.filters.presetActions(preset.name)}
            className='absolute top-0.5 right-0.5 size-6 rounded-full opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [&_svg]:size-4'
          >
            <MoreHorizIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuLabel>{preset.name}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onRename}>
            <EditIcon />
            {strings.filters.renamePreset}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canShareLook(preset)} onSelect={onShare}>
            <ShareIcon />
            {strings.webVisual.copyPresetLink}
          </DropdownMenuItem>
          {canShareLook(preset) ? null : (
            <p className='max-w-60 px-2 pb-1.5 text-xs text-muted-foreground'>
              {strings.filters.sharePresetLut}
            </p>
          )}
          <DropdownMenuItem variant='destructive' onSelect={onDelete}>
            <DeleteIcon />
            {strings.filters.deletePreset}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function NameForm({
  title,
  name,
  onSave,
}: {
  title: string
  name: string
  onSave: (name: string) => void
}) {
  return (
    <DialogContent aria-describedby={undefined}>
      <form
        className='grid gap-4'
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('name')
          const typed = typeof value === 'string' ? value.trim() : ''
          if (typed) onSave(typed)
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Input
          name='name'
          aria-label={strings.filters.presetName}
          defaultValue={name}
          maxLength={MAX_PRESET_NAME}
          required
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button' variant='outline'>
              {strings.common.cancel}
            </Button>
          </DialogClose>
          <Button type='submit'>{strings.common.save}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function LinkForm({ onAdd }: { onAdd: (link: string) => void }) {
  return (
    <DialogContent aria-describedby={undefined}>
      <form
        className='grid gap-4'
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('link')
          if (typeof value === 'string' && value.trim()) onAdd(value)
        }}
      >
        <DialogHeader>
          <DialogTitle>{strings.webVisual.importPresetLink}</DialogTitle>
        </DialogHeader>
        <Input
          name='link'
          aria-label={strings.webVisual.presetLink}
          placeholder='https://trimo.nyv.app/f/#…'
          required
          autoFocus
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button' variant='outline'>
              {strings.common.cancel}
            </Button>
          </DialogClose>
          <Button type='submit'>{strings.filters.importPreset}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

const copyLink = async (preset: LookPreset) => {
  const code = encodeSharedPreset(preset)
  if (code === null) return
  await navigator.clipboard.writeText(sharedPresetUrl(code)).then(
    () => toast(strings.webVisual.presetLinkCopied),
    () => toast.error(strings.webProjects.saveFailed)
  )
}
