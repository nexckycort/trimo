import {
  CAPTION_LAYOUT_IDS,
  CAPTION_STYLE_IDS,
  type CaptionStyle,
  captionStyleOf,
  captionSources,
  isCaption,
  removeCaptions,
  restyleCaptions,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ProgressTrack } from '../progress-track'
import { useTool, useToolState } from '../tools/tool-context'
import { useTranscript } from '../transcript/transcript-store'
import { CAPTION_LINES_TOOL } from './caption-lines-panel'
import {
  cancelCaptions,
  captionProgress,
  chooseCaptions,
  generateCaptions,
  importSubtitles,
  loadSpeechLocales,
  useCaptions,
} from './captions-store'
import { LanguageMenu } from './language-menu'
import { SpeechGate } from './speech-gate'

export function CaptionsPanel() {
  const styles = useStyles()
  useEffect(() => {
    void loadSpeechLocales()
  }, [])
  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <LanguageMenu />
        <EditLinesButton />
        <RemoveCaptionsButton />
      </View>
      <LayoutPicker />
      <StylePicker />
      <GenerateRow />
      <ImportRow />
    </View>
  )
}

function RemoveCaptionsButton() {
  const { edit } = useTool()
  const hasCaptions = useToolState((state) =>
    state.project.texts.some(isCaption)
  )
  const running = useCaptions((state) => state.running)
  if (!hasCaptions) return null
  return (
    <Button
      variant='ghost'
      size='icon'
      accessibilityLabel={strings.captions.removeAll}
      disabled={running}
      onPress={() => edit(removeCaptions)}
    >
      <ButtonIcon name={TRASH} />
    </Button>
  )
}

function EditLinesButton() {
  const { openPanel } = useTool()
  const hasCaptions = useToolState((state) =>
    state.project.texts.some(isCaption)
  )
  const running = useCaptions((state) => state.running)
  if (!hasCaptions) return null
  return (
    <Button
      variant='ghost'
      size='icon'
      accessibilityLabel={strings.captions.editLines}
      disabled={running}
      onPress={() => openPanel(CAPTION_LINES_TOOL)}
    >
      <ButtonIcon name={PENCIL} />
    </Button>
  )
}

function LayoutPicker() {
  const layout = useCaptions((state) => state.layout)
  const running = useCaptions((state) => state.running)
  return (
    <ToggleGroup
      type='single'
      value={layout}
      disabled={running}
      accessibilityLabel={strings.captions.layout}
      onValueChange={(value) => {
        const next = CAPTION_LAYOUT_IDS.find((id) => id === value)
        if (next) chooseCaptions({ layout: next })
      }}
    >
      {CAPTION_LAYOUT_IDS.map((id) => (
        <ToggleGroupItem
          key={id}
          value={id}
          accessibilityLabel={strings.captions.layouts[id]}
        >
          <ToggleGroupItemText>
            {strings.captions.layouts[id]}
          </ToggleGroupItemText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function StylePicker() {
  const { edit } = useTool()
  const applied = useToolState((state) => captionStyleOf(state.project))
  const chosen = useCaptions((state) => state.style)
  const choose = (style: CaptionStyle) => {
    chooseCaptions({ style, placement: null })
    edit((project) => restyleCaptions(project, style))
  }
  return (
    <ToggleGroup
      type='single'
      value={applied ?? chosen}
      accessibilityLabel={strings.captions.style}
      onValueChange={(value) => {
        const style = CAPTION_STYLE_IDS.find((id) => id === value)
        if (style) choose(style)
      }}
    >
      {CAPTION_STYLE_IDS.map((style) => (
        <ToggleGroupItem
          key={style}
          value={style}
          accessibilityLabel={strings.captions.styles[style]}
        >
          <ToggleGroupItemText>
            {strings.captions.styles[style]}
          </ToggleGroupItemText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function GenerateRow() {
  const { edit } = useTool()
  const running = useCaptions((state) => state.running)
  const hasSources = useToolState(
    (state) => captionSources(state.project).length > 0
  )
  const transcribing = useTranscript(
    (state) => state.analysis.status === 'working'
  )
  const locale = useCaptions((state) => state.locale)
  const hasCaptions = useToolState((state) =>
    state.project.texts.some(isCaption)
  )
  if (running) return <ProgressRow />
  return (
    <SpeechGate>
      <Button
        disabled={!locale || !hasSources || transcribing}
        onPress={() => void generateCaptions(edit)}
      >
        <ButtonIcon name={CAPTIONS} />
        <ButtonText>
          {hasCaptions
            ? strings.captions.regenerate
            : strings.captions.generate}
        </ButtonText>
      </Button>
    </SpeechGate>
  )
}

function ImportRow() {
  const { edit, pause } = useTool()
  const running = useCaptions((state) => state.running)
  return (
    <Button
      variant='outline'
      disabled={running}
      onPress={async () => {
        await pause()
        await importSubtitles(edit)
      }}
    >
      <ButtonIcon name={IMPORT} />
      <ButtonText>{strings.captions.importFile}</ButtonText>
    </Button>
  )
}

function ProgressRow() {
  const styles = useStyles()

  return (
    <View style={styles.row}>
      <View style={styles.progress}>
        <Text numberOfLines={1} style={styles.note} maxFontSizeMultiplier={1.5}>
          {strings.captions.generating}
        </Text>
        <ProgressTrack value={captionProgress} />
      </View>
      <Button variant='outline' size='sm' onPress={cancelCaptions}>
        <ButtonText>{strings.common.cancel}</ButtonText>
      </Button>
    </View>
  )
}

const PENCIL = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const TRASH = { ios: 'trash', android: 'delete', web: 'delete' } as const
const IMPORT = {
  ios: 'square.and.arrow.down',
  android: 'upload_file',
  web: 'upload_file',
} as const
const CAPTIONS = {
  ios: 'captions.bubble',
  android: 'closed_caption',
  web: 'closed_caption',
} as const

const useStyles = createStyles((colors) => ({
  panel: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  note: { color: colors.mutedForeground, fontSize: 13 },
  progress: { flex: 1, gap: Spacing.xs },
}))
