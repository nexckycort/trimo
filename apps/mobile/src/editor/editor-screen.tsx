import {
  clipAtTime,
  deleteClip,
  insertClips,
  MIN_CLIP_US,
  MIN_TEXT_US,
  moveAudioClip,
  projectDurationUs,
  splitClip,
  trimAudioClip,
  trimClip,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { PreviewViewRef } from 'trimo-engine'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { pickMedia } from '@/lib/media-import'
import { AudioButton } from './audio/audio-button'
import { SelectionPanel } from './audio/selection-panel'
import { useEditor, useProject } from './editor-store'
import { EditorToolbar, ToolbarButton } from './editor-toolbar'
import { ClipFilters } from './filters/clip-filters'
import { KeyframeButton } from './keyframe-button'
import { OverlayButton } from './overlay/overlay-button'
import { OverlayHandle } from './overlay/overlay-handle'
import { OverlayPanel } from './overlay/overlay-panel'
import { Preview } from './preview'
import { TextButton } from './text/text-button'
import { TextHandle } from './text/text-handle'
import { TextPanel } from './text/text-panel'
import { Timecode } from './timecode'
import { Timeline } from './timeline/timeline'
import { usePlayback } from './use-playback'

export function EditorScreen() {
  const router = useRouter()
  const project = useProject()
  const editor = useEditor()
  const durationUs = projectDurationUs(project)
  const previewRef = useRef<PreviewViewRef>(null)
  const playback = usePlayback(previewRef, durationUs)
  const [filterClipId, setFilterClipId] = useState<string | null>(null)
  const filtering = project.clips.some((clip) => clip.id === filterClipId)

  const addMedia = async () => {
    const assets = await pickMedia()
    editor.edit((current) =>
      insertClips(
        current,
        assets.map((asset) => ({ clipId: randomUUID(), asset })),
        playback.playheadUs.get()
      )
    )
  }

  const openExport = async () => {
    if (playback.playing.get()) await playback.pause()
    router.push('/editor/export')
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.common.close}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={20}
            tintColor={Colors.text}
          />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {project.name}
        </Text>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.editor.export}
          disabled={durationUs === 0}
          onPress={openExport}
          hitSlop={12}
        >
          <SymbolView
            name={{
              ios: 'square.and.arrow.up',
              android: 'ios_share',
              web: 'ios_share',
            }}
            size={20}
            tintColor={durationUs === 0 ? Colors.textSecondary : Colors.text}
          />
        </Pressable>
      </View>

      <View style={styles.stage}>
        <Preview project={project} previewRef={previewRef} playback={playback}>
          <TextHandle playheadUs={playback.playheadUs} />
          <OverlayHandle playheadUs={playback.playheadUs} />
        </Preview>
        <SelectionPanel />
        <TextPanel playheadUs={playback.playheadUs} />
        <OverlayPanel playheadUs={playback.playheadUs} />
      </View>

      <View style={styles.transport}>
        <Timecode playheadUs={playback.playheadUs} durationUs={durationUs} />
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={
            playback.isPlaying ? strings.editor.pause : strings.editor.play
          }
          onPress={playback.toggle}
          hitSlop={12}
        >
          <SymbolView
            name={
              playback.isPlaying
                ? { ios: 'pause.fill', android: 'pause', web: 'pause' }
                : { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' }
            }
            size={26}
            tintColor={Colors.text}
          />
        </Pressable>
        <View style={styles.history}>
          <KeyframeButton playheadUs={playback.playheadUs} />
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={strings.editor.undo}
            disabled={editor.history.past.length === 0}
            onPress={editor.undo}
            hitSlop={8}
          >
            <SymbolView
              name={{
                ios: 'arrow.uturn.backward',
                android: 'undo',
                web: 'undo',
              }}
              size={20}
              tintColor={Colors.text}
            />
          </Pressable>
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={strings.editor.redo}
            disabled={editor.history.future.length === 0}
            onPress={editor.redo}
            hitSlop={8}
          >
            <SymbolView
              name={{
                ios: 'arrow.uturn.forward',
                android: 'redo',
                web: 'redo',
              }}
              size={20}
              tintColor={Colors.text}
            />
          </Pressable>
        </View>
      </View>

      <View>
        <Timeline
          project={project}
          playback={playback}
          selectedClipId={editor.selectedClipId}
          onSelect={editor.select}
          onTrim={(clipId, edge, deltaUs) =>
            editor.edit((current) => trimClip(current, clipId, edge, deltaUs))
          }
          selectedAudioClipId={editor.selectedAudioClipId}
          onSelectAudio={editor.selectAudio}
          onMoveAudio={(audioClipId, startUs) =>
            editor.edit((current) =>
              moveAudioClip(current, audioClipId, startUs)
            )
          }
          onTrimAudio={(audioClipId, edge, deltaUs) =>
            editor.edit((current) =>
              trimAudioClip(current, audioClipId, edge, deltaUs)
            )
          }
        />
        {filterClipId === null ? null : (
          <ClipFilters
            clipId={filterClipId}
            onDone={() => setFilterClipId(null)}
          />
        )}
      </View>

      <EditorToolbar>
        <ToolbarButton
          label={strings.editor.split}
          symbol={{
            ios: 'scissors',
            android: 'content_cut',
            web: 'content_cut',
          }}
          disabled={durationUs === 0}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
            editor.edit((current) =>
              splitClip(current, playback.playheadUs.get(), randomUUID())
            )
          }}
        />
        <ToolbarButton
          label={strings.common.delete}
          symbol={{ ios: 'trash', android: 'delete', web: 'delete' }}
          disabled={editor.selectedClipId === null}
          onPress={() => {
            const clipId = editor.selectedClipId
            if (!clipId) return
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            editor.edit((current) => deleteClip(current, clipId))
            editor.select(null)
          }}
        />
        <ToolbarButton
          label={strings.filters.title}
          symbol={{
            ios: 'camera.filters',
            android: 'photo_filter',
            web: 'photo_filter',
          }}
          disabled={durationUs === 0}
          onPress={() =>
            setFilterClipId(
              filtering
                ? null
                : (editor.selectedClipId ??
                    clipAtTime(project, playback.playheadUs.get())?.id ??
                    null)
            )
          }
        />
        <ToolbarButton
          label={strings.editor.add}
          symbol={{ ios: 'plus', android: 'add', web: 'add' }}
          onPress={addMedia}
        />
        <AudioButton
          playheadUs={playback.playheadUs}
          disabled={durationUs === 0}
        />
        <TextButton
          playheadUs={playback.playheadUs}
          disabled={durationUs < MIN_TEXT_US}
        />
        <OverlayButton
          playheadUs={playback.playheadUs}
          disabled={durationUs < MIN_CLIP_US}
        />
      </EditorToolbar>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  stage: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.md,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  history: { flexDirection: 'row', gap: Spacing.lg },
})
