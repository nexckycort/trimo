import { useEffect, useMemo } from 'react'
import { Platform, Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { DialogSurface } from '@/components/ui/dialog'
import { ProgressRing } from '@/components/ui/progress-ring'
import { font, space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from './editor-store'
import { usePreviewFullscreen } from './fullscreen/fullscreen-store'
import { blockingPercent, needsDialog, quietPercent } from './proxy-gate'
import { hurryProxies, skipProxies, useProxies } from './proxy-store'

const backgroundOnly = Platform.OS === 'android'

const useProxyAssets = () => {
  const assets = useEditor((state) => state.history.present.assets)
  return useMemo(() => Object.values(assets), [assets])
}

export function OptimizingDialog() {
  return backgroundOnly ? null : <BlockingDialog />
}

function BlockingDialog() {
  const styles = useStyles()
  const assets = useProxyAssets()
  const open = useProxies((state) =>
    needsDialog(assets, state.progress, state.skipped)
  )
  useEffect(() => {
    hurryProxies(open)
    return () => hurryProxies(false)
  }, [open])
  return (
    <DialogSurface open={open} onRequestClose={skipProxies}>
      <View style={styles.content}>
        <OptimizingProgress />
        <Button variant='ghost' onPress={skipProxies}>
          <ButtonText>{strings.editor.skipOptimizing}</ButtonText>
        </Button>
      </View>
    </DialogSurface>
  )
}

function OptimizingProgress() {
  const styles = useStyles()
  const assets = useProxyAssets()
  const percent = useProxies(
    (state) => blockingPercent(assets, state.progress, state.skipped) ?? 100
  )
  return (
    <View
      accessible
      accessibilityRole='progressbar'
      accessibilityLabel={strings.editor.optimizingMedia}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.progress}
    >
      <ProgressRing percent={percent} />
      <Text style={styles.label}>{strings.editor.optimizingMedia}</Text>
    </View>
  )
}

export function OptimizingIndicator() {
  const styles = useStyles()
  const assets = useProxyAssets()
  const percent = useProxies((state) =>
    quietPercent(
      assets,
      state.progress,
      backgroundOnly ? undefined : state.skipped
    )
  )
  const fullscreen = usePreviewFullscreen()
  if (percent === null || fullscreen) return null
  return (
    <View
      accessible
      accessibilityRole='progressbar'
      accessibilityLabel={strings.editor.optimizingMedia}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.track}
    >
      <View style={[styles.fill, { transform: [{ scaleX: percent / 100 }] }]} />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  content: { gap: space.lg },
  progress: { alignItems: 'center', gap: space.lg },
  label: { ...font.button, color: colors.foreground, textAlign: 'center' },
  track: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: colors.border,
    pointerEvents: 'none',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.tint,
    transformOrigin: 'left',
  },
}))
