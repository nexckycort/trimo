import {
  arrangePicks,
  droppedPicks,
  formatSlotDuration,
  isBuiltInTemplate,
  isTemplateScene,
  type Picks,
  pickFits,
  projectFromTemplate,
  spreadPicks,
  type Template,
  type TemplateSlot,
  templateSlots,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { busyUntilEditorOpens, busyWhile } from '@/lib/busy'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { pickMedia, pickOneMedia } from '@/lib/media-import'
import { saveProject } from '@/lib/project-storage'
import { markFromTemplate } from '@/lib/template-storage'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import { createStyles } from '@/theme/use-theme'
import { SlotChip } from './slot-chip'
import { pendingPicks } from './templates-store'

export function FillTemplateScreen({ template }: { template: Template }) {
  const styles = useStyles()
  const { back, replace } = useRouter()
  const source = template.project
  const slots = templateSlots(source)
  const fillable = slots.filter((slot) => !isTemplateScene(slot.assetId)).length
  const builtIn = isBuiltInTemplate(template.id)
  const assign = (assets: Picks) =>
    builtIn
      ? spreadPicks(source, assets)
      : slots.map((_, index) => assets[index])
  const [picks, setPicks] = useState(() => assign(pendingPicks(template.id)))
  const kept = useRef({ picks, committed: false })
  const [selected, setSelected] = useState(0)

  useEffect(
    () => () => {
      if (!kept.current.committed)
        deleteMediaFiles(droppedPicks(kept.current.picks, []))
    },
    []
  )

  const fits = pickFits(source, picks)
  const firstTooShort = fits.indexOf(false)

  const replacePicks = (next: Picks) => {
    deleteMediaFiles(droppedPicks(kept.current.picks, next))
    kept.current.picks = next
    setPicks(next)
  }

  const selectAll = async () => {
    const assets = await pickMedia(fillable)
    if (assets.length === 0) return
    replacePicks(assign(assets))
    setSelected(0)
  }

  const pickSlot = async (index: number) => {
    setSelected(index)
    const asset = await pickOneMedia()
    if (!asset) return
    replacePicks(slots.map((_, at) => (at === index ? asset : picks[at])))
  }

  const start = async () => {
    const project = projectFromTemplate(template, picks, {
      id: randomUUID(),
      name: template.name,
      now: Date.now(),
    })
    if (!project) return
    kept.current.committed = true
    await busyWhile(async () => {
      await saveProject(builtIn ? arrangePicks(project) : project)
      await markFromTemplate(project.id, template.id)
    })
    busyUntilEditorOpens()
    replace({
      pathname: '/template-editor/[id]',
      params: { id: project.id },
    })
  }

  const coverOf = (index: number) => {
    const pick = picks[index]
    const clip = source.clips[index]
    return pick
      ? { uri: pick.uri, timeUs: 0 }
      : {
          uri: clip && source.assets[clip.assetId]?.uri,
          timeUs: clip?.inUs ?? 0,
        }
  }
  const covers = slots.map((_, index) => coverOf(index))
  const shown = coverOf(selected)
  const tooShort = slots[firstTooShort]

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.common.close}
          onPress={() => back()}
        >
          <ButtonIcon name={CLOSE} />
        </Button>
        <Text style={styles.title} numberOfLines={1} accessibilityRole='header'>
          {template.name}
        </Text>
      </View>
      <View style={styles.stage}>
        <View
          style={[
            styles.cover,
            { aspectRatio: source.canvas.width / source.canvas.height },
          ]}
        >
          {shown.uri ? (
            <Cover uri={shown.uri} timeUs={shown.timeUs} />
          ) : (
            <CoverPlaceholder />
          )}
        </View>
      </View>
      <Text style={[styles.hint, tooShort ? styles.error : null]}>
        {tooShort
          ? strings.templates.tooShort(formatSlotDuration(tooShort.durationUs))
          : builtIn
            ? strings.templates.yearEnd.hint
            : strings.templates.pickHint}
      </Text>
      <FlatList
        horizontal
        data={slots}
        keyExtractor={slotKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stripContent}
        style={styles.strip}
        renderItem={({ item, index }) => (
          <SlotChip
            index={index}
            durationUs={item.durationUs}
            uri={covers[index]?.uri}
            timeUs={covers[index]?.timeUs ?? 0}
            selected={index === selected}
            invalid={!fits[index]}
            onPress={pickSlot}
          />
        )}
      />
      <View style={styles.footer}>
        <Button variant='secondary' style={styles.grow} onPress={selectAll}>
          <ButtonText>{strings.templates.select(fillable)}</ButtonText>
        </Button>
        <Button
          style={styles.grow}
          disabled={firstTooShort !== -1}
          onPress={start}
        >
          <ButtonText>{strings.templates.next}</ButtonText>
        </Button>
      </View>
    </SafeAreaView>
  )
}

const slotKey = (slot: TemplateSlot) => slot.clipId

const CLOSE = { ios: 'xmark', android: 'close', web: 'close' } as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontSize: 15,
    fontWeight: '600',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  cover: {
    height: '100%',
    maxWidth: '100%',
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  hint: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  error: { color: colors.destructive },
  strip: { flexGrow: 0, paddingVertical: Spacing.md },
  stripContent: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  footer: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  grow: { flex: 1 },
}))
