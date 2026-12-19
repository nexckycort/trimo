import {
  MAX_TRANSCRIPT_MINUTES,
  sameTranscriptSource,
  transcriptSource,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect, useMemo } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import {
  downloadSpeechLocale,
  loadSpeechLocales,
  useCaptions,
} from '../captions/captions-store'
import { LanguageMenu } from '../captions/language-menu'
import { DOWNLOAD } from '../captions/symbols'
import { PanelMessage } from '../rough-cut/panel'
import { useSelectedClip, useTool, useToolState } from '../tools/tool-context'
import {
  cancelTranscript,
  clearPicked,
  pickFillers,
  type ReadyTranscript,
  setTranscriptReview,
  startTranscript,
  transcriptProgress,
  type TranscriptIdentity,
  useTranscript,
} from './transcript-store'
import { TranscriptWords } from './transcript-word-list'
import { wordRows } from './transcript-words'
import { useCutPlan } from './use-cut-plan'

export function TranscriptPanel() {
  const styles = useStyles()
  const project = useToolState((state) => state.project)
  const clip = useSelectedClip()
  useEffect(() => {
    void loadSpeechLocales()
  }, [])
  if (!clip) return null
  const target = transcriptSource(project, clip.id)
  if (target.status !== 'ready')
    return (
      <View style={styles.message}>
        <PanelMessage>
          {target.status === 'tooLong'
            ? strings.transcript.tooLong(MAX_TRANSCRIPT_MINUTES)
            : strings.transcript.unsupported}
        </PanelMessage>
      </View>
    )
  return <TranscriptEditor source={target.source} />
}

function TranscriptEditor({ source }: { source: TranscriptIdentity }) {
  const analysis = useTranscript((state) => state.analysis)
  const recognized =
    analysis.status === 'ready' && analysis.source.clipId === source.clipId
      ? analysis
      : null
  const stale =
    recognized !== null && !sameTranscriptSource(source, recognized.source)
  const shown = recognized !== null && !stale ? recognized : null
  const rows = useMemo(
    () => (shown ? wordRows(shown.words.length) : []),
    [shown]
  )
  const suggestions = useMemo(() => new Set(shown?.fillers ?? []), [shown])
  return (
    <TranscriptWords
      rows={rows}
      words={shown?.words ?? []}
      suggestions={suggestions}
      header={
        <TranscriptHeader
          source={source}
          recognized={recognized}
          stale={stale}
        />
      }
      footer={shown ? <TranscriptFooter ready={shown} /> : null}
    />
  )
}

function TranscriptHeader({
  source,
  recognized,
  stale,
}: {
  source: TranscriptIdentity
  recognized: ReadyTranscript | null
  stale: boolean
}) {
  const styles = useStyles()
  const status = useTranscript((state) => state.analysis.status)
  const working = status === 'working'
  const message = stale ? strings.transcript.stale : transcriptStatus(status)
  return (
    <View style={styles.header}>
      <Text style={styles.note} maxFontSizeMultiplier={1.5}>
        {strings.transcript.hintTouch}
      </Text>
      <LanguageMenu disabled={working} />
      {working ? (
        <ProgressRow />
      ) : (
        <TranscribeButton source={source} recognized={recognized !== null} />
      )}
      {message ? <PanelMessage>{message}</PanelMessage> : null}
      <Text style={styles.note} maxFontSizeMultiplier={1.5}>
        {strings.transcript.localDevice}
      </Text>
    </View>
  )
}

const transcriptStatus = (status: string) =>
  status === 'failed' || status === 'empty' || status === 'cancelled'
    ? strings.transcript[status]
    : null

function TranscribeButton({
  source,
  recognized,
}: {
  source: TranscriptIdentity
  recognized: boolean
}) {
  const styles = useStyles()
  const { pause } = useTool()
  const available = useCaptions((state) => state.available)
  const captionsRunning = useCaptions((state) => state.running)
  const locale = useCaptions((state) =>
    state.options.find((option) => option.tag === state.locale)
  )
  if (!available)
    return (
      <Text style={styles.note} maxFontSizeMultiplier={1.5}>
        {strings.captions.unavailable}
      </Text>
    )
  if (locale && !locale.installed)
    return (
      <Button
        variant='secondary'
        onPress={() => void downloadSpeechLocale(locale.tag)}
      >
        <ButtonIcon name={DOWNLOAD} />
        <ButtonText>{strings.captions.getLanguage}</ButtonText>
      </Button>
    )
  return (
    <Button
      testID='transcript-start'
      variant={recognized ? 'outline' : 'default'}
      disabled={!locale || captionsRunning}
      onPress={async () => {
        if (!locale) return
        await pause()
        void startTranscript(source, locale.tag)
      }}
    >
      <ButtonText>
        {recognized ? strings.transcript.again : strings.transcript.transcribe}
      </ButtonText>
    </Button>
  )
}

function ProgressRow() {
  const styles = useStyles()
  return (
    <View style={styles.progress}>
      <View style={styles.fill}>
        <Progress
          value={transcriptProgress}
          label={() => strings.transcript.busy}
        />
      </View>
      <Button variant='outline' size='sm' onPress={cancelTranscript}>
        <ButtonText>{strings.common.cancel}</ButtonText>
      </Button>
    </View>
  )
}

function TranscriptFooter({ ready }: { ready: ReadyTranscript }) {
  const styles = useStyles()
  const { pause, seek } = useTool()
  const picked = useTranscript((state) => state.picked)
  const cut = useCutPlan()
  const first = ready.words.find((_, index) => picked.has(index))
  return (
    <View style={styles.footer}>
      {ready.fillers.length > 0 ? (
        <Button variant='secondary' size='sm' onPress={pickFillers}>
          <ButtonText>
            {strings.transcript.selectFillers(ready.fillers.length)}
          </ButtonText>
        </Button>
      ) : null}
      {picked.size > 0 ? (
        <View style={styles.actions}>
          <Button
            variant='outline'
            size='sm'
            onPress={async () => {
              if (!first) return
              await pause()
              seek(first.startUs)
            }}
          >
            <ButtonText>{strings.transcript.seek}</ButtonText>
          </Button>
          <Button variant='ghost' size='sm' onPress={clearPicked}>
            <ButtonText>{strings.transcript.clear}</ButtonText>
          </Button>
        </View>
      ) : null}
      {cut?.summary ? <PanelMessage>{cut.summary}</PanelMessage> : null}
      <Button
        testID='transcript-review'
        disabled={!cut?.ready}
        onPress={() => setTranscriptReview(true)}
      >
        <ButtonText>{strings.transcript.review}</ButtonText>
      </Button>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  message: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  header: { gap: Spacing.sm, paddingBottom: Spacing.xs },
  footer: { gap: Spacing.sm },
  note: { ...font.label, fontWeight: '400', color: colors.mutedForeground },
  progress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  fill: { flex: 1 },
  actions: { flexDirection: 'row', gap: Spacing.sm },
}))
