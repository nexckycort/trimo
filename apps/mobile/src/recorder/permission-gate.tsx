import {
  PermissionStatus,
  useCameraPermissions,
  useMicrophonePermissions,
} from 'expo-camera'
import { router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { type ReactNode, useEffect } from 'react'
import { AppState, Linking, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useRecorder, useRecorderActions } from './recorder-context'

export function PermissionGate({ children }: { children: ReactNode }) {
  const [camera, requestCamera, getCamera] = useCameraPermissions()
  const [microphone, requestMicrophone, getMicrophone] =
    useMicrophonePermissions()
  const muted = useRecorder((state) => state.muted)
  const actions = useRecorderActions()

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      void getCamera()
      void getMicrophone()
    })
    return () => subscription.remove()
  }, [getCamera, getMicrophone])

  useEffect(() => {
    if (!camera || !microphone) return
    if (camera.granted && microphone.status === PermissionStatus.UNDETERMINED)
      return void requestMicrophone()
    if (camera.granted) return actions.setMuted(!microphone.granted)
    if (camera.status === PermissionStatus.UNDETERMINED) void requestCamera()
  }, [camera, microphone, requestCamera, requestMicrophone, actions])

  if (!camera || !microphone) return null
  if (!camera.granted)
    return (
      <PermissionRequest>
        {camera.canAskAgain ? (
          <Button onPress={() => void requestCamera()}>
            <ButtonText>{strings.recorder.allow}</ButtonText>
          </Button>
        ) : (
          <Button onPress={() => void Linking.openSettings()}>
            <ButtonText>{strings.recorder.openSettings}</ButtonText>
          </Button>
        )}
      </PermissionRequest>
    )
  if (muted === null) return null
  return children
}

function PermissionRequest({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <SafeAreaView style={styles.screen}>
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={strings.common.close}
        onPress={() => router.back()}
      >
        <ButtonIcon name={{ ios: 'xmark', android: 'close', web: 'close' }} />
      </Button>
      <View style={styles.content}>
        <SymbolView
          name={{ ios: 'video.fill', android: 'videocam', web: 'videocam' }}
          size={40}
          tintColor={colors.primary}
        />
        <Text style={styles.title}>{strings.recorder.permissionTitle}</Text>
        <Text style={styles.body}>{strings.recorder.permissionBody}</Text>
        {children}
      </View>
    </SafeAreaView>
  )
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, padding: Spacing.sm },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.xl,
  },
  title: { color: colors.foreground, fontSize: 22, fontWeight: '700' },
  body: {
    color: colors.mutedForeground,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
}))
