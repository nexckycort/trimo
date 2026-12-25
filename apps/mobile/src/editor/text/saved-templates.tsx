import {
  applySavedTextTemplate,
  blockLayersOf,
  isCaption,
  isSavedTextTemplateApplied,
  mainLayerOf,
  type SavedTextTemplate,
  type TextOverlay,
  templateLayersOf,
} from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { BrandNameDialog } from '@/brand/brand-name-dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { rememberCaptionPlacement } from '../captions/captions-store'
import { useEditor } from '../editor-store'
import { useTool, useToolState } from '../tools/tool-context'
import { BlockTile } from './block-tile'
import { useMyFonts } from './my-fonts-store'
import { templateBadge } from './template-badge'
import { TemplateNotice } from './template-notice'
import { TemplateTile, TileFrame } from './template-tile'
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
  const templates = isCaption(text)
    ? saved.filter((template) => blockLayersOf(template.layers).length === 0)
    : saved
  const colors = useColors()
  const { edit, playheadUs, select } = useTool()
  const texts = useToolState((state) => state.project.texts)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [deleting, setDeleting] = useState<SavedTextTemplate | null>(null)
  const apply = (template: SavedTextTemplate) => {
    void Haptics.selectionAsync()
    const timeUs = playheadUs.get()
    select({ scope: 'text', id: text.id })
    edit((project) =>
      applySavedTextTemplate(project, text.id, template, {
        timeUs,
        placeholder: strings.text.placeholder,
        fonts: useMyFonts.getState().fonts,
      })
    )
    rememberCaptionPlacement(text)
  }
  const rename = (template: SavedTextTemplate) =>
    setNaming({ mode: 'rename', template })
  const save = (name: string) => {
    if (naming?.mode === 'rename') renameTemplate(naming.template.id, name)
    const layers = templateLayersOf(
      useEditor.getState().history.present,
      text.id,
      playheadUs.get()
    )
    if (naming?.mode === 'save' && layers) {
      saveTemplate({
        id: randomUUID(),
        name,
        createdAt: Date.now(),
        layers,
      })
      toast(strings.textTemplates.saved)
    }
    setNaming(null)
  }
  return (
    <>
      {templates.length === 0 ? (
        <TemplateNotice message={strings.textTemplates.noMine}>
          <Button
            variant='outline'
            size='sm'
            testID='text-template-save'
            onPress={() => setNaming({ mode: 'save' })}
          >
            <ButtonIcon name={ADD} />
            <ButtonText>{strings.textTemplates.save}</ButtonText>
          </Button>
        </TemplateNotice>
      ) : (
        <FlatList
          horizontal
          data={templates}
          keyExtractor={templateKey}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.options}
          ListHeaderComponent={
            <TileFrame
              label={strings.textTemplates.save}
              testID='text-template-save'
              onPress={() => setNaming({ mode: 'save' })}
            >
              <SymbolView
                name={ADD}
                size={22}
                tintColor={colors.mutedForeground}
              />
            </TileFrame>
          }
          renderItem={({ item }) => (
            <SavedTemplate
              template={item}
              sample={text.text}
              selected={isSavedTextTemplateApplied(texts, text.id, item)}
              onApply={apply}
              onRename={rename}
              onDelete={setDeleting}
            />
          )}
        />
      )}
      <BrandNameDialog
        open={naming !== null}
        title={
          naming?.mode === 'rename'
            ? strings.textTemplates.rename
            : strings.textTemplates.save
        }
        label={strings.textTemplates.name}
        name={
          naming?.mode === 'rename'
            ? naming.template.name
            : strings.textTemplates.defaultName(templates.length + 1)
        }
        required
        onOpenChange={(open) => {
          if (!open) setNaming(null)
        }}
        onSave={save}
      />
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
            <AlertDialogCancel>
              <ButtonText>{strings.common.cancel}</ButtonText>
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onPress={() => {
                if (deleting) deleteTemplate(deleting.id)
              }}
            >
              <ButtonText>{strings.common.delete}</ButtonText>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const SavedTemplate = memo(function SavedTemplate({
  template,
  sample,
  selected,
  onApply,
  onRename,
  onDelete,
}: {
  template: SavedTextTemplate
  sample: string
  selected: boolean
  onApply: (template: SavedTextTemplate) => void
  onRename: (template: SavedTextTemplate) => void
  onDelete: (template: SavedTextTemplate) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const look = mainLayerOf(template.layers)
  const block = blockLayersOf(template.layers)
  if (!look) return null
  const tile = {
    label: template.name,
    selected,
    testID: `saved-text-template-${template.name}`,
    onPress: () => onApply(template),
    onLongPress: () => setMenuOpen(true),
  }
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <View>
        {block.length > 0 ? (
          <BlockTile layers={block} {...tile} />
        ) : (
          <TemplateTile look={look} sample={sample} {...tile} />
        )}
        <DropdownMenuTrigger
          accessibilityLabel={strings.textTemplates.actions(template.name)}
          hitSlop={8}
          style={templateBadge.corner}
        >
          <SymbolView name={MORE} size={14} tintColor={media.foreground} />
        </DropdownMenuTrigger>
      </View>
      <DropdownMenuContent align='end'>
        <DropdownMenuLabel>{template.name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onRename(template)}>
          <DropdownMenuItemIcon name={RENAME} />
          <DropdownMenuItemText>
            {strings.textTemplates.rename}
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem
          variant='destructive'
          onSelect={() => onDelete(template)}
        >
          <DropdownMenuItemIcon name={DELETE} />
          <DropdownMenuItemText>
            {strings.textTemplates.delete}
          </DropdownMenuItemText>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
})

const templateKey = (template: SavedTextTemplate) => template.id

const ADD = { ios: 'plus', android: 'add', web: 'add' } as const
const MORE = {
  ios: 'ellipsis',
  android: 'more_horiz',
  web: 'more_horiz',
} as const
const RENAME = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const DELETE = { ios: 'trash', android: 'delete', web: 'delete' } as const

const styles = StyleSheet.create({
  options: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
})
