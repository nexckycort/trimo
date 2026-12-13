import {
  DEFAULT_CUT_SNAP_TOLERANCE_US,
  planCutSnaps,
  snapCutsToBeats,
} from '@trimo/core'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { useTool, useToolState } from '../tools/tool-context'
import { PanelMessage, usePanelStyles } from './panel'
import { ParamSlider } from './param-slider'

const formatSeconds = (value: number) => {
  'worklet'
  return `${(value / 1_000_000).toFixed(2)} s`
}

export function SnapPanel() {
  const styles = usePanelStyles()
  const { edit } = useTool()
  const project = useToolState((state) => state.project)
  const [toleranceUs, setToleranceUs] = useState(DEFAULT_CUT_SNAP_TOLERANCE_US)
  const count =
    project.markers.length === 0 ? 0 : planCutSnaps(project, toleranceUs).length
  const message =
    project.markers.length === 0
      ? strings.roughCut.noBeats
      : count === 0
        ? strings.roughCut.noCuts
        : strings.roughCut.moves(count)

  return (
    <View style={styles.body}>
      <ParamSlider
        label={strings.roughCut.reach}
        value={toleranceUs}
        min={50_000}
        max={500_000}
        step={10_000}
        format={formatSeconds}
        onCommit={setToleranceUs}
      />
      <PanelMessage>{message}</PanelMessage>
      <Button
        disabled={count === 0}
        onPress={() => {
          edit((current) => snapCutsToBeats(current, toleranceUs))
          toast(message)
        }}
      >
        <ButtonText>{strings.roughCut.snapAction}</ButtonText>
      </Button>
    </View>
  )
}
