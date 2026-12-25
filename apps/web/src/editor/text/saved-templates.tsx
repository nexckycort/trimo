import {
  applySavedTextTemplate,
  isSavedTextTemplateApplied,
  blockLayersOf,
  isCaption,
  mainLayerOf,
  MAX_PRESET_NAME,
  type SavedTextTemplate,
  type TextOverlay,
  templateLayersOf,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import BookmarkAddIcon from '~icons/material-symbols/bookmark-add'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import EditIcon from '~icons/material-symbols/edit'
import MoreHorizIcon from '~icons/material-symbols/more-horiz'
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
import { fontLibraryStore } from '@/projects/font-library-storage'
import { rememberCaptionPlacement } from '../captions/captions-store'
import { edit, select, useProject } from '../editor-store'
import { playheadUs } from '../transport'
import { BlockSample } from './block-sample'
import { loadMyFonts, useTextFonts } from './my-fonts-store'
import { OptionTile, OptionTiles } from './option-tiles'
import { TemplateSample } from './template-sample'
import {
  deleteTemplate,
  renameTemplate,
  saveTemplate,
} from './text-templates-store'

type Naming = { mode: 'save' } | { mode: 'rename'; template: SavedTextTemplate }

export function SavedTemplates({
  text,
  templates: saved,
}: {
  text: TextOverlay
  templates: readonly SavedTextTemplate[]
}) {
  useTextFonts()
  const templates = isCaption(text)
    ? saved.filter((template) => blockLayersOf(template.layers).length === 0)
    : saved
  const [naming, setNaming] = useState<Naming | null>(null)
  const [deleting, setDeleting] = useState<SavedTextTemplate | null>(null)
  const project = useProject()
  const save = async (name: string) => {
    const layers = templateLayersOf(project, text.id, playheadUs())
    if (naming?.mode === 'rename') void renameTemplate(naming.template.id, name)
    if (
      naming?.mode === 'save' &&
      layers &&
      (await saveTemplate({
        id: crypto.randomUUID(),
        name,
        createdAt: Date.now(),
        layers,
      }))
    )
      toast(strings.textTemplates.saved)
  }
  return (
    <>
      {templates.length === 0 ? (
        <Empty className='p-4'>
          <EmptyHeader>
            <EmptyDescription>{strings.textTemplates.noMine}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <OptionTiles
          label={strings.textTemplates.mine}
          value={
            templates.find((template) =>
              isSavedTextTemplateApplied(project.texts, text.id, template)
            )?.id ?? ''
          }
          onValueChange={(id) => {
            const template = templates.find((option) => option.id === id)
            if (template) void apply(text.id, template)
          }}
        >
          {templates.map((template) => (
            <SavedTile
              key={template.id}
              template={template}
              words={text.text}
              onRename={() => setNaming({ mode: 'rename', template })}
              onDelete={() => setDeleting(template)}
            />
          ))}
        </OptionTiles>
      )}
      <Button
        variant='outline'
        size='sm'
        className='self-center'
        onClick={() => setNaming({ mode: 'save' })}
      >
        <BookmarkAddIcon />
        {strings.textTemplates.save}
      </Button>
      <Dialog
        open={naming !== null}
        onOpenChange={(open) => {
          if (!open) setNaming(null)
        }}
      >
        {naming ? (
          <NameForm
            title={
              naming.mode === 'rename'
                ? strings.textTemplates.rename
                : strings.textTemplates.save
            }
            name={
              naming.mode === 'rename'
                ? naming.template.name
                : strings.textTemplates.defaultName(templates.length + 1)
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
              {strings.textTemplates.deleteConfirm(deleting?.name ?? '')}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) void deleteTemplate(deleting.id)
              }}
            >
              {strings.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const apply = async (textId: string, template: SavedTextTemplate) => {
  const timeUs = playheadUs()
  await loadMyFonts()
  select({ scope: 'text', id: textId })
  edit((project) =>
    applySavedTextTemplate(project, textId, template, {
      timeUs,
      placeholder: strings.text.placeholder,
      fonts: fontLibraryStore.state,
    })
  )
  rememberCaptionPlacement(textId)
}

function SavedTile({
  template,
  words,
  onRename,
  onDelete,
}: {
  template: SavedTextTemplate
  words: string
  onRename: () => void
  onDelete: () => void
}) {
  const look = mainLayerOf(template.layers)
  const block = blockLayersOf(template.layers)
  return (
    <div className='group relative flex min-w-0 flex-col'>
      <OptionTile value={template.id} label={template.name}>
        {block.length > 0 ? (
          <BlockSample layers={block} />
        ) : look ? (
          <TemplateSample look={look} words={words} />
        ) : null}
      </OptionTile>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='secondary'
            size='icon'
            aria-label={strings.textTemplates.actions(template.name)}
            className='absolute top-1.5 right-1.5 size-6 rounded-full opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [&_svg]:size-4'
          >
            <MoreHorizIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuLabel>{template.name}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onRename}>
            <EditIcon />
            {strings.textTemplates.rename}
          </DropdownMenuItem>
          <DropdownMenuItem variant='destructive' onSelect={onDelete}>
            <DeleteIcon />
            {strings.textTemplates.delete}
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
          aria-label={strings.textTemplates.name}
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
