import { isBuildingProxies, proxyPercent } from '@trimo/core'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { DialogSurface } from '@/components/ui/dialog'
import { ProgressRing } from '@/components/ui/progress-ring'
import { font, space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from './editor-store'
import { hurryProxies, skipProxies, useProxies } from './proxy-store'

export function OptimizingDialog() {
  const styles = useStyles()
  const assets = useEditor((state) => state.history.present.assets)
  const open = useProxies((state) =>
    isBuildingProxies(Object.values(assets), state.progress, state.skipped)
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
  const assets = useEditor((state) => state.history.present.assets)
  const percent = useProxies((state) =>
    proxyPercent(Object.values(assets), state.progress)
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

const useStyles = createStyles((colors) => ({
  content: { gap: space.lg },
  progress: { alignItems: 'center', gap: space.lg },
  label: { ...font.button, color: colors.foreground, textAlign: 'center' },
}))
