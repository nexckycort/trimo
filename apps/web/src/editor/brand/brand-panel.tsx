import {
  activeKit,
  type BrandMedia,
  createKit,
  deleteKit,
  duplicateKit,
  MEDIA_CATEGORIES,
  type MediaCategory,
  mediaIn,
  moveBrandMedia,
  removeBrandMedia,
  renameKit,
  setActiveKit,
} from '@trimo/core'
import { useState } from 'react'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import { BrandColors } from './brand-colors'
import { BrandFonts } from './brand-fonts'
import { importBrandMedia, placeBrandMedia } from './brand-media'
import { BrandResource } from './brand-resource'
import {
  updateBrandKit,
  updateBrandLibrary,
  useBrandKit,
  useBrandLibrary,
} from './brand-store'
import { BrandResourceActions } from './resource-actions'

const SECTIONS = ['colors', 'fonts', ...MEDIA_CATEGORIES] as const

export function EditorBrandPanel() {
  return <BrandPanel onApply={(item) => void placeBrandMedia(item)} />
}

export function BrandPanel({
  onApply,
}: {
  onApply?: (item: BrandMedia) => void
}) {
  const active = useBrandKit((kit) => kit.id)
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('colors')
  return (
    <div className='flex flex-col gap-4'>
      <KitControls />
      <select
        aria-label={strings.brand.addResourceTitle}
        className='h-9 rounded border border-input bg-background px-2 text-sm'
        value={section}
        onChange={(event) => {
          const next = SECTIONS.find(
            (option) => option === event.currentTarget.value
          )
          if (next) setSection(next)
        }}
      >
        {SECTIONS.map((item) => (
          <option key={item} value={item}>
            {strings.brand.sections[item]}
          </option>
        ))}
      </select>
      {section === 'colors' ? (
        <BrandColors key={active} />
      ) : section === 'fonts' ? (
        <BrandFonts key={active} />
      ) : (
        <ManageMedia category={section} onApply={onApply} />
      )}
    </div>
  )
}

function KitControls() {
  const library = useBrandLibrary((state) => state)
  const kit = activeKit(library)
  const [name, setName] = useState('')
  return (
    <div className='space-y-2'>
      <select
        className='h-9 w-full rounded border border-input bg-background px-2 text-sm'
        aria-label={strings.brand.myKits}
        value={kit.id}
        onChange={(event) => {
          const id = event.currentTarget.value
          void updateBrandLibrary((state) => setActiveKit(state, id))
        }}
      >
        {library.kits.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <form
        className='flex flex-wrap gap-2'
        onSubmit={(event) => {
          event.preventDefault()
          const entered = name.trim()
          if (!entered) return
          void updateBrandLibrary((state) =>
            createKit(state, crypto.randomUUID(), entered)
          )
          setName('')
        }}
      >
        <Input
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          placeholder={strings.brand.kitNameLabel}
          aria-label={strings.brand.kitNameLabel}
        />
        <Button type='submit' disabled={!name.trim()}>
          {strings.brand.newKit}
        </Button>
        <Button
          type='button'
          variant='secondary'
          disabled={!name.trim()}
          onClick={() => {
            const entered = name.trim()
            void updateBrandLibrary((state) =>
              renameKit(state, kit.id, entered)
            )
            setName('')
          }}
        >
          {strings.brand.rename}
        </Button>
      </form>
      <div className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          size='sm'
          onClick={() =>
            void updateBrandLibrary((state) =>
              duplicateKit(
                state,
                kit.id,
                crypto.randomUUID(),
                strings.brand.copyName(kit.name)
              )
            )
          }
        >
          {strings.brand.duplicate}
        </Button>
        <DeleteKitButton
          id={kit.id}
          name={kit.name}
          disabled={library.kits.length < 2}
        />
      </div>
    </div>
  )
}

function DeleteKitButton({
  id,
  name,
  disabled,
}: {
  id: string
  name: string
  disabled: boolean
}) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button
        variant='ghost'
        size='sm'
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {strings.common.delete}
      </Button>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{strings.brand.deleteKitTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {strings.brand.deleteKitMessage(name)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                void updateBrandLibrary((state) => deleteKit(state, id))
              }
            >
              {strings.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ManageMedia({
  category,
  onApply,
}: {
  category: MediaCategory
  onApply: ((item: BrandMedia) => void) | undefined
}) {
  const kit = useBrandKit((value) => value)
  const media = mediaIn(kit, category)
  return (
    <div className='space-y-2'>
      <Button onClick={() => void importBrandMedia(kit.id, category)}>
        {strings.brand.fromFiles}
      </Button>
      {media.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {strings.brand.mediaEmpty}
        </p>
      ) : null}
      <ul className='space-y-2'>
        {media.map((item, index) => (
          <li
            className='flex flex-wrap items-center justify-between gap-2'
            key={item.id}
          >
            {onApply ? (
              <Button
                variant='outline'
                className='h-auto p-1'
                aria-label={strings.brand.apply}
                onClick={() => onApply(item)}
              >
                <BrandResource item={item} />
              </Button>
            ) : (
              <BrandResource item={item} />
            )}
            <BrandResourceActions
              label={strings.brand.sections[category]}
              previous={
                index > 0
                  ? () =>
                      void updateBrandKit((current) =>
                        moveBrandMedia(current, item.id, -1)
                      )
                  : undefined
              }
              next={
                index < media.length - 1
                  ? () =>
                      void updateBrandKit((current) =>
                        moveBrandMedia(current, item.id, 1)
                      )
                  : undefined
              }
              remove={() =>
                void updateBrandKit((current) =>
                  removeBrandMedia(current, item.id)
                )
              }
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
