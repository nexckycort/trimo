import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ButtonIcon } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { strings } from '@/i18n/strings'
import { panelTool } from './registry'
import { useToolStore } from './tool-store'

export function ToolSheet() {
  const panelId = useToolStore((state) => state.panelId)
  const closePanel = useToolStore((state) => state.closePanel)
  const tool = panelTool(panelId)
  const [shown, setShown] = useState(tool)
  if (tool && tool !== shown) setShown(tool)
  const Panel = shown?.panel

  return (
    <Sheet
      open={tool !== undefined}
      modal={false}
      onOpenChange={(open) => {
        if (!open) closePanel()
      }}
    >
      {shown && Panel ? (
        <SheetContent key={shown.id} snapPoints={shown.snapPoints}>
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
        </SheetContent>
      ) : null}
    </Sheet>
  )
}

const DONE = { ios: 'checkmark', android: 'check', web: 'check' } as const

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
})
