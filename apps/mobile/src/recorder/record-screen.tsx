import type { Asset } from '@trimo/core'
import { useKeepAwake } from 'expo-keep-awake'
import { router } from 'expo-router'
import { StatusBar, View } from 'react-native'
import { createStyles } from '@/theme/use-theme'
import { CameraFrame } from './camera-frame'
import { PermissionGate } from './permission-gate'
import { finishRecording } from './record-video'
import { RecorderProvider } from './recorder-context'
import { RecorderControls } from './recorder-controls'
import { RecorderErrorDialog } from './recorder-error-dialog'
import { RecorderTopBar } from './recorder-top-bar'
import { ScriptSheet } from './script-sheet'
import { Teleprompter } from './teleprompter'

export function RecordScreen() {
  const styles = useStyles()
  useKeepAwake()
  return (
    <RecorderProvider onRecorded={onRecorded}>
      <StatusBar hidden />
      <View style={styles.screen}>
        <PermissionGate>
          <CameraFrame />
          <Teleprompter />
          <RecorderTopBar />
          <RecorderControls />
          <ScriptSheet />
          <RecorderErrorDialog />
        </PermissionGate>
      </View>
    </RecorderProvider>
  )
}

const onRecorded = (asset: Asset) => {
  finishRecording(asset)
  router.back()
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
}))
