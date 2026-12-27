import {
  applyClipLook,
  canShareLook,
  type Clip,
  clipLookOf,
  encodeSharedPreset,
  type LookPreset,
  sharedPresetUrl,
} from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { FlatList, Share, Text, useWindowDimensions, View } from 'react-native'
import { NameDialog } from '@/components/name-dialog'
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
import { DeleteDialog } from '@/projects/delete-dialog'
import { createStyles, useColors } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { FilterCard } from './filter-card'
import { CARD_GAP, fitFilterCards } from './filter-card-size'
import { FilterSwatch } from './filter-swatch'
import {
  deletePreset,
  renamePreset,
  saveLookPreset,
  useLookPresets,
} from './look-presets-store'

type Naming = { mode: 'save' } | { mode: 'rename'; preset: LookPreset }

export function LookPresets({ clip }: { clip: Clip }) {
  const styles = useStyles()
  const colors = useColors()
  const presets = useLookPresets((state) => state.presets)
  const luts = useToolState((state) => state.project.luts)
  const { edit } = useTool()
  const { width } = useWindowDimensions()
  const [room, setRoom] = useState(0)
  const fit = fitFilterCards(width, room)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [deleting, setDeleting] = useState<LookPreset | null>(null)
  const apply = (preset: LookPreset) => {
    void Haptics.selectionAsync()
    edit((project) => applyClipLook(project, clip.id, preset))
  }
  const save = async (name: string) => {
    if (
      naming?.mode === 'rename' &&
      !(await renamePreset(naming.preset.id, name))
    )
      return
    if (naming?.mode === 'save') {
      if (
        !(await saveLookPreset({
          id: randomUUID(),
          name,
          ...clipLookOf(clip, luts),
        }))
      )
        return
      toast(strings.filters.presetSaved)
    }
    setNaming(null)
  }
  const cards: Card[] = [SAVE, ...presets]
  return (
    <View
      style={[styles.presets, { height: fit.height }]}
      onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
    >
      {presets.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{strings.filters.presetsEmpty}</Text>
          <Button
            variant='outline'
            size='sm'
            testID='preset-save'
            onPress={() => setNaming({ mode: 'save' })}
          >
            <ButtonIcon name={ADD} />
            <ButtonText>{strings.filters.savePreset}</ButtonText>
          </Button>
        </View>
      ) : (
        <FlatList
          key={fit.columns}
          style={[styles.list, { height: fit.visible }]}
          data={cards}
          numColumns={fit.columns}
          keyExtractor={cardKey}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
          renderItem={({ item }) =>
            item === SAVE ? (
              <FilterCard
                label={strings.filters.savePreset}
                size={fit.size}
                selected={false}
                testID='preset-save'
                onPress={() => setNaming({ mode: 'save' })}
              >
                <SymbolView
                  name={ADD}
                  size={22}
                  tintColor={colors.mutedForeground}
                />
              </FilterCard>
            ) : (
              <PresetCard
                preset={item}
                size={fit.size}
                onApply={apply}
                onRename={(preset) => setNaming({ mode: 'rename', preset })}
                onShare={sharePreset}
                onDelete={setDeleting}
              />
            )
          }
        />
      )}
      <NameDialog
        open={naming !== null}
        title={
          naming?.mode === 'rename'
            ? strings.filters.renamePreset
            : strings.filters.savePreset
        }
        label={strings.filters.presetName}
        name={
          naming?.mode === 'rename'
            ? naming.preset.name
            : strings.filters.defaultPresetName(presets.length + 1)
        }
        maxLength={40}
        required
        onOpenChange={(open) => {
          if (!open) setNaming(null)
        }}
        onSave={save}
      />
      <DeleteDialog
        open={deleting !== null}
        title={strings.filters.deletePresetConfirm(deleting?.name ?? '')}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        onDelete={() => {
          if (deleting) void deletePreset(deleting.id)
        }}
      />
    </View>
  )
}

const PresetCard = memo(function PresetCard({
  preset,
  size,
  onApply,
  onRename,
  onShare,
  onDelete,
}: {
  preset: LookPreset
  size: number
  onApply: (preset: LookPreset) => void
  onRename: (preset: LookPreset) => void
  onShare: (preset: LookPreset) => void
  onDelete: (preset: LookPreset) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <FilterCard
        label={preset.name}
        size={size}
        selected={false}
        testID={`preset-${preset.name}`}
        onPress={() => onApply(preset)}
        onLongPress={() => setMenuOpen(true)}
        badge={
          <DropdownMenuTrigger
            accessibilityLabel={strings.filters.presetActions(preset.name)}
            hitSlop={8}
            style={styles.more}
          >
            <SymbolView name={MORE} size={14} tintColor={media.foreground} />
          </DropdownMenuTrigger>
        }
      >
        {preset.filter ? (
          <FilterSwatch kind={preset.filter} />
        ) : (
          <SymbolView
            name={preset.lut ? LUT : TUNE}
            size={22}
            tintColor={colors.mutedForeground}
          />
        )}
      </FilterCard>
      <DropdownMenuContent align='end'>
        <DropdownMenuLabel>{preset.name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onRename(preset)}>
          <DropdownMenuItemIcon name={RENAME} />
          <DropdownMenuItemText>
            {strings.filters.renamePreset}
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canShareLook(preset)}
          onSelect={() => onShare(preset)}
        >
          <DropdownMenuItemIcon name={SHARE} />
          <DropdownMenuItemText>
            {strings.filters.sharePreset}
          </DropdownMenuItemText>
        </DropdownMenuItem>
        {canShareLook(preset) ? null : (
          <Text style={styles.menuNote}>{strings.filters.sharePresetLut}</Text>
        )}
        <DropdownMenuItem
          variant='destructive'
          onSelect={() => onDelete(preset)}
        >
          <DropdownMenuItemIcon name={DELETE} />
          <DropdownMenuItemText>
            {strings.filters.deletePreset}
          </DropdownMenuItemText>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
})

const SAVE = 'save'

type Card = typeof SAVE | LookPreset

const cardKey = (card: Card) => (card === SAVE ? SAVE : card.id)

const ADD = { ios: 'plus', android: 'add', web: 'add' } as const
const MORE = {
  ios: 'ellipsis',
  android: 'more_horiz',
  web: 'more_horiz',
} as const
const RENAME = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const SHARE = {
  ios: 'square.and.arrow.up',
  android: 'share',
  web: 'share',
} as const
const DELETE = { ios: 'trash', android: 'delete', web: 'delete' } as const
const LUT = {
  ios: 'cube',
  android: 'deployed_code',
  web: 'deployed_code',
} as const
const TUNE = {
  ios: 'slider.horizontal.3',
  android: 'tune',
  web: 'tune',
} as const

const useStyles = createStyles((colors) => ({
  presets: { flexShrink: 1 },
  list: { flexGrow: 0 },
  grid: { paddingHorizontal: Spacing.sm, gap: CARD_GAP },
  row: { gap: CARD_GAP },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  emptyText: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
  },
  menuNote: {
    maxWidth: 240,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
    color: colors.mutedForeground,
    fontSize: 12,
  },
  more: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.scrim,
  },
}))

const sharePreset = (preset: LookPreset) => {
  const code = encodeSharedPreset(preset)
  if (code === null) return
  void Share.share({
    message: strings.filters.sharePresetMessage(
      preset.name,
      sharedPresetUrl(code)
    ),
  })
}
