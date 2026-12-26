import { type ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ButtonIcon } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  useSheetClearance,
} from '@/components/ui/sheet'
import { restingSnapPoints } from '@/components/ui/sheet-snap'
import { strings } from '@/i18n/strings'
import { panelTool } from './registry'
import { useToolStore } from './tool-store'
import type { PanelTool } from './types'

export function ToolSheet() {
  const panelId = useToolStore((state) => state.panelId)
  const closePanel = useToolStore((state) => state.closePanel)
  const tool = panelTool(panelId)
  const [shown, setShown] = useState(tool)
  if (tool && tool !== shown) setShown(tool)
  const Panel = shown?.panel
  const controlsHeight = useToolStore((state) => state.controlsHeight)

  return (
    <Sheet
      open={tool !== undefined}
      modal={false}
      onOpenChange={(open) => {
        if (!open) closePanel()
      }}
    >
      {shown && Panel && controlsHeight > 0 ? (
        <ToolSheetContent
          key={shown.id}
          tool={shown}
          controlsHeight={controlsHeight}
        >
          <SheetHeader>
            <View style={styles.header}>
              <View style={styles.title}>
                <SheetTitle>{shown.label}</SheetTitle>
              </View>
              <SheetClose accessibilityLabel={strings.common.done}>
                <ButtonIcon name={DONE} />
              </SheetClose>
            </View>
          </SheetHeader>
          <Panel />
        </ToolSheetContent>
      ) : null}
    </Sheet>
  )
}

function ToolSheetContent({
  tool,
  controlsHeight,
  children,
}: {
  tool: PanelTool
  controlsHeight: number
  children: ReactNode
}) {
  const clearance = useSheetClearance()
  const [resting] = useState(controlsHeight - clearance)
  if (tool.coversTransport)
    return <SheetContent snapPoints={tool.snapPoints}>{children}</SheetContent>
  if (tool.snapPoints)
    return (
      <SheetContent snapPoints={restingSnapPoints(tool.snapPoints, resting)}>
        {children}
      </SheetContent>
    )
  return <SheetContent maxHeight={resting}>{children}</SheetContent>
}

const DONE = { ios: 'checkmark', android: 'check', web: 'check' } as const

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
})
