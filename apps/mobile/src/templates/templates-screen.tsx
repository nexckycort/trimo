import { Spacing } from '@trimo/theme'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { Text } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { Toaster } from '@/components/ui/toast'
import { strings } from '@/i18n/strings'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { createStyles } from '@/theme/use-theme'
import { ExploreTemplates } from './explore-templates'
import { MyTemplates } from './my-templates'
import type { TemplateRow } from './template-row'
import {
  pickForTemplate,
  refreshDrafts,
  refreshTemplates,
} from './templates-store'

export function TemplatesScreen() {
  const styles = useStyles()
  const bottomSpace = useSafeAreaInsets().bottom + TAB_BAR_CLEARANCE
  const { push } = useRouter()

  useFocusEffect(
    useCallback(() => {
      void refreshTemplates()
      void refreshDrafts()
    }, [])
  )

  const openTemplate = async (row: Pick<TemplateRow, 'id' | 'clipCount'>) => {
    await pickForTemplate(row)
    push({ pathname: '/template/[id]', params: { id: row.id } })
  }

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      <Text style={styles.title} accessibilityRole='header'>
        {strings.templates.title}
      </Text>
      <Tabs defaultValue='explore'>
        <TabsList variant='underline'>
          <TabsTrigger value='explore'>
            <TabsTriggerText>{strings.templates.explore}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='mine'>
            <TabsTriggerText>{strings.templates.mine}</TabsTriggerText>
          </TabsTrigger>
        </TabsList>
        <TabsContent value='explore'>
          <ExploreTemplates bottomSpace={bottomSpace} onUse={openTemplate} />
        </TabsContent>
        <TabsContent value='mine'>
          <MyTemplates bottomSpace={bottomSpace} onUse={openTemplate} />
        </TabsContent>
      </Tabs>
      <Toaster />
    </SafeAreaView>
  )
}

const EDGES = ['top'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  title: {
    color: colors.foreground,
    fontSize: 34,
    fontWeight: '700',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
}))
