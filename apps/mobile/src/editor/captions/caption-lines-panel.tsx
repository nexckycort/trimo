import { captionsInOrder } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { TextAnimationControls } from '../text/animation-panel'
import { TextStyleControls } from '../text/text-style-panel'
import { useToolState } from '../tools/tool-context'
import { CaptionLines } from './caption-lines'

export const CAPTION_LINES_TOOL = 'text.captionLines'

export function CaptionLinesPanel() {
  const styles = useStyles()
  const captions = useToolState((state) => captionsInOrder(state.project))
  const [activeId, setActiveId] = useState<string | null>(null)
  const active =
    captions.find((caption) => caption.id === activeId) ?? captions[0]
  return (
    <Tabs defaultValue='text'>
      <View style={styles.body}>
        <TabsContent value='text'>
          <CaptionLines
            captions={captions}
            activeId={activeId}
            onActivate={setActiveId}
          />
        </TabsContent>
        <TabsContent value='style'>
          {active ? (
            <ScrollView>
              <TextStyleControls text={active} />
            </ScrollView>
          ) : (
            <NoLines />
          )}
        </TabsContent>
        <TabsContent value='animation'>
          {active ? <TextAnimationControls text={active} /> : <NoLines />}
        </TabsContent>
      </View>
      <View style={styles.tabs}>
        <TabsList>
          <TabsTrigger value='text'>
            <TabsTriggerText>{strings.text.add}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='style'>
            <TabsTriggerText>{strings.text.style}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='animation'>
            <TabsTriggerText>{strings.textStyle.animation}</TabsTriggerText>
          </TabsTrigger>
        </TabsList>
      </View>
    </Tabs>
  )
}

function NoLines() {
  const styles = useStyles()
  return (
    <Text style={styles.empty} maxFontSizeMultiplier={1.5}>
      {strings.captions.noLines}
    </Text>
  )
}

const useStyles = createStyles((colors) => ({
  body: { flex: 1 },
  tabs: { paddingTop: Spacing.sm, paddingBottom: Spacing.md },
  empty: {
    color: colors.mutedForeground,
    fontSize: 13,
    paddingHorizontal: Spacing.lg,
  },
}))
