import { router } from 'expo-router'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { SliderValue } from '@/components/ui/slider'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useElapsed, useRecorder, useRecorderActions } from './recorder-context'
import { formatRecordingTime } from './recorder-math'

export const TOP_BAR_HEIGHT = 56

export function RecorderTopBar() {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const idle = useRecorder((state) => state.status === 'idle')
  return (
    <View style={[styles.bar, { top: insets.top }]}>
      {idle ? <IdleTools /> : <RecordingClock />}
    </View>
  )
}

function IdleTools() {
  const styles = useStyles()
  const actions = useRecorderActions()
  const facing = useRecorder((state) => state.settings.facing)
  const quality = useRecorder((state) => state.settings.quality)
  const grid = useRecorder((state) => state.settings.grid)
  const timer = useRecorder((state) => state.settings.timer)
  const prompter = useRecorder((state) => state.settings.prompter.visible)
  const torch = useRecorder((state) => state.torch)
  const label = strings.recorder
  return (
    <>
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={strings.common.close}
        onPress={() => router.back()}
      >
        <ButtonIcon name={{ ios: 'xmark', android: 'close', web: 'close' }} />
      </Button>
      <View style={styles.tools}>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={timer === 0 ? label.timerOff : label.timer(timer)}
          onPress={actions.cycleTimer}
        >
          {timer === 0 ? (
            <ButtonIcon
              name={{ ios: 'timer', android: 'timer_off', web: 'timer_off' }}
            />
          ) : (
            <ButtonText>{label.timerShort(timer)}</ButtonText>
          )}
        </Button>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={grid ? label.gridOff : label.gridOn}
          onPress={actions.toggleGrid}
        >
          <ButtonIcon
            name={
              grid
                ? {
                    ios: 'square.grid.3x3.fill',
                    android: 'grid_on',
                    web: 'grid_on',
                  }
                : {
                    ios: 'square.grid.3x3',
                    android: 'grid_off',
                    web: 'grid_off',
                  }
            }
          />
        </Button>
        <Button
          variant='ghost'
          size='icon'
          disabled={facing === 'front'}
          accessibilityLabel={torch ? label.torchOff : label.torchOn}
          onPress={actions.toggleTorch}
        >
          <ButtonIcon
            name={
              torch
                ? { ios: 'bolt.fill', android: 'flash_on', web: 'flash_on' }
                : { ios: 'bolt.slash', android: 'flash_off', web: 'flash_off' }
            }
          />
        </Button>
        <Button
          variant='ghost'
          size='sm'
          accessibilityLabel={label.quality(quality)}
          onPress={actions.toggleQuality}
        >
          <ButtonText>{quality}</ButtonText>
        </Button>
        <Button
          variant={prompter ? 'secondary' : 'ghost'}
          size='icon'
          accessibilityLabel={
            prompter ? label.hideTeleprompter : label.showTeleprompter
          }
          onPress={actions.togglePrompterVisible}
        >
          <ButtonIcon
            name={{ ios: 'text.alignleft', android: 'subject', web: 'subject' }}
          />
        </Button>
      </View>
    </>
  )
}

function RecordingClock() {
  const styles = useStyles()
  const elapsed = useElapsed()
  const paused = useRecorder((state) => state.status === 'paused')
  return (
    <View style={styles.clock}>
      <View style={[styles.dot, paused ? styles.pausedDot : null]} />
      <SliderValue
        value={elapsed}
        format={formatRecordingTime}
        style={styles.time}
      />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: TOP_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
  },
  tools: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  clock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.destructive,
  },
  pausedDot: { backgroundColor: colors.mutedForeground },
  time: {
    minWidth: 64,
    fontSize: 17,
    textAlign: 'left',
    color: colors.foreground,
    fontVariant: ['tabular-nums'],
  },
}))
