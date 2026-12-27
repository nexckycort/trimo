import {
  arrangePicks,
  assignPicks,
  differentPicks,
  droppedPicks,
  formatSlotDuration,
  hasBackdrop,
  isBuiltInTemplate,
  isNestedTemplate,
  maxPicksOf,
  NESTED_VIDEOS_ID,
  type Picks,
  pickFits,
  projectFromTemplate,
  swapPicks,
  syncNestedLayers,
  type Template,
  templateForPicks,
  templateSlots,
  YEAR_BURST_ID,
  YEAR_TUNNEL_ID,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { TrimoEngine } from 'trimo-engine'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { discardPicks, preparePickedVideo } from '@/editor/proxy-store'
import { nextWarmupVideo } from '@/editor/proxy-warmup'
import { strings } from '@/i18n/strings'
import { busyUntilEditorOpens, busyWhile } from '@/lib/busy'
import { saveProject } from '@/lib/project-storage'
import {
  pickForSlot,
  pickForSlots,
  withNestedStills,
} from '@/lib/template-media'
import {
  forgetPicks,
  markFromTemplate,
  savePicks,
} from '@/lib/template-storage'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import { createStyles } from '@/theme/use-theme'
import { SlotStrip } from './slot-strip'

export function FillTemplateScreen({
  template: base,
  saved,
}: {
  template: Template
  saved: Picks
}) {
  const styles = useStyles()
  const { back, replace } = useRouter()
  const flexible = isNestedTemplate(base.id)
  const maxPicks = maxPicksOf(base)
  const [picks, setPicks] = useState(() =>
    saved.length === templateForPicks(base, saved).project.clips.length
      ? saved
      : assignPicks(base, saved)
  )
  const template = templateForPicks(base, picks)
  const source = template.project
  const slots = templateSlots(source)
  const builtIn = isBuiltInTemplate(template.id)
  const [selected, setSelected] = useState(0)
  const active = useSharedValue(0)
  const select = (index: number) => {
    active.set(index)
    setSelected(index)
  }
  const committed = useRef(false)

  const fits = pickFits(source, picks)
  const firstTooShort = fits.indexOf(false)
  const firstVideo = fits[0] ? picks[0] : undefined
  useEffect(() => {
    preparePickedVideo(firstVideo)
  }, [firstVideo])

  const secondVideo = fits[1]
    ? nextWarmupVideo(firstVideo, picks[1])
    : undefined
  useEffect(() => {
    const cancel = preparePickedVideo(secondVideo)
    return () => {
      if (!committed.current) cancel?.()
    }
  }, [secondVideo])

  const replacePicks = async (next: Picks) => {
    setPicks(next)
    await savePicks(template.id, next)
    discardPicks(droppedPicks(picks, next))
  }

  const selectAll = async () => {
    const assets = await pickForSlots(template.id, maxPicks)
    if (assets.length === 0) return
    select(0)
    await replacePicks(assignPicks(base, assets))
  }

  const chosen = differentPicks(picks)

  const addPicks = async () => {
    const assets = await pickForSlots(template.id, maxPicks - chosen.length)
    if (assets.length === 0) return
    await replacePicks(assignPicks(base, [...chosen, ...assets]))
  }

  const pickSlot = async (index: number) => {
    select(index)
    const asset = await pickForSlot(template.id)
    if (!asset) return
    const next = slots.map((_, at) => (at === index ? asset : picks[at]))
    await replacePicks(
      flexible && chosen.length === 0 ? assignPicks(base, next) : next
    )
  }

  const swap = (from: number, to: number) => {
    select(to)
    void replacePicks(swapPicks(picks, from, to))
  }

  const start = async () => {
    const project = startedFrom(template, picks)
    if (!project) return
    committed.current = true
    const filled = await busyWhile(async () => {
      const arranged = builtIn
        ? syncNestedLayers(await withNestedStills(arrangePicks(project)))
        : project
      await saveProject(arranged)
      await markFromTemplate(project.id, template.id)
      forgetPicks(template.id)
      return arranged
    })
    busyUntilEditorOpens(filled, base)
    TrimoEngine.traceBegin('open-project')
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
          : hintOf(template.id)}
      </Text>
      <View style={styles.strip}>
        <SlotStrip
          slots={slots}
          covers={covers}
          fits={fits}
          active={active}
          selected={selected}
          onPress={pickSlot}
          onSwap={swap}
          {...(hasBackdrop(template.project) && {
            firstName: strings.templates.backdrop,
          })}
        />
      </View>
      <View style={styles.footer}>
        <Button variant='secondary' style={styles.grow} onPress={selectAll}>
          <ButtonText>
            {flexible
              ? wordsOf(template.id).choose
              : strings.templates.select(slots.length)}
          </ButtonText>
        </Button>
        {flexible && chosen.length > 0 ? (
          <Button
            variant='secondary'
            style={styles.grow}
            disabled={chosen.length >= maxPicks}
            onPress={addPicks}
          >
            <ButtonText>{strings.templates.nestedPhotos.add}</ButtonText>
          </Button>
        ) : null}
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

const startedFrom = (template: Template, picks: Picks) =>
  projectFromTemplate(template, picks, {
    id: randomUUID(),
    name: template.name,
    now: Date.now(),
  })

const wordsOf = (templateId: string) => {
  if (templateId === YEAR_TUNNEL_ID) return strings.templates.yearTunnel
  if (templateId === YEAR_BURST_ID) return strings.templates.yearBurst
  return templateId === NESTED_VIDEOS_ID
    ? strings.templates.nestedVideos
    : strings.templates.nestedPhotos
}

const hintOf = (templateId: string) => {
  if (isNestedTemplate(templateId)) return wordsOf(templateId).hint
  return isBuiltInTemplate(templateId)
    ? strings.templates.yearEnd.hint
    : strings.templates.pickHint
}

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
  strip: { paddingVertical: Spacing.md },
  footer: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  grow: { flex: 1 },
}))
