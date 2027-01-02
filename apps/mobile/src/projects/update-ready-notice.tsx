import { useFocusEffect } from 'expo-router'
import * as Updates from 'expo-updates'
import { useCallback, useState } from 'react'
import { AppState, Text, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { font, motion, radius, space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { flushSave } from '@/lib/save-queue'
import { checkForUpdates } from '@/settings/update-check'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { createStyles } from '@/theme/use-theme'
import { createUpdateRecheck } from './update-recheck'

const copy = strings.updateReady

const recheck = createUpdateRecheck(
  () => checkForUpdates(Updates, () => {}),
  Date.now()
)

export function UpdateReadyNotice() {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { isUpdatePending } = Updates.useUpdates()
  const [dismissed, setDismissed] = useState(false)

  useFocusEffect(
    useCallback(() => {
      if (!Updates.isEnabled || isUpdatePending) return undefined
      void recheck(Date.now())
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void recheck(Date.now())
      })
      return () => subscription.remove()
    }, [isUpdatePending])
  )

  if (!isUpdatePending || dismissed) return null
  return (
    <Animated.View
      testID='update-ready'
      accessibilityLiveRegion='polite'
      entering={FadeIn.duration(motion.enterMs)}
      exiting={FadeOut.duration(motion.exitMs)}
      style={[styles.card, { bottom: insets.bottom + TAB_BAR_CLEARANCE }]}
    >
      <Text style={styles.title}>{copy.title}</Text>
      <View style={styles.actions}>
        <Button variant='ghost' size='sm' onPress={() => setDismissed(true)}>
          <ButtonText>{copy.later}</ButtonText>
        </Button>
        <Button size='sm' onPress={() => void restart()}>
          <ButtonText>{copy.restart}</ButtonText>
        </Button>
      </View>
    </Animated.View>
  )
}

const restart = () =>
  flushSave()
    .then(() => Updates.reloadAsync())
    .catch((error: unknown) => {
      reportError(error, { area: 'update-ready.restart' })
      toast(copy.failed)
    })

const useStyles = createStyles((colors) => ({
  card: {
    position: 'absolute',
    alignSelf: 'center',
    width: '92%',
    maxWidth: 480,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  title: { ...font.body, color: colors.foreground, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: space.sm, marginLeft: 'auto' },
}))
