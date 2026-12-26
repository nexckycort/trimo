import { isNestedTemplate, type Template } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { strings } from '@/i18n/strings'
import { AudioTab } from './audio-tab'
import { MusicTab } from './music-tab'
import { TextTab } from './text-tab'
import { VideoTab } from './video-tab'

export function TemplateTabs({
  template,
  onFrame,
}: {
  template: Template | null
  onFrame: (clipId: string) => void
}) {
  const [tab, setTab] = useState('video')
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <View style={styles.content}>
        <TabsContent value='video'>
          <VideoTab template={template} onFrame={onFrame} />
        </TabsContent>
        <TabsContent value='audio'>
          {template && isNestedTemplate(template.id) ? (
            <MusicTab template={template} />
          ) : (
            <AudioTab template={template} />
          )}
        </TabsContent>
        <TabsContent value='text'>
          <TextTab />
        </TabsContent>
      </View>
      <View style={styles.list}>
        <TabsList>
          <TabsTrigger value='video'>
            <TabsTriggerText>{strings.templates.video}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='audio'>
            <TabsTriggerText>{strings.templates.audio}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='text'>
            <TabsTriggerText>{strings.templates.text}</TabsTriggerText>
          </TabsTrigger>
        </TabsList>
      </View>
    </Tabs>
  )
}

const styles = StyleSheet.create({
  content: { height: 216, paddingTop: Spacing.sm },
  list: { paddingBottom: Spacing.sm },
})
