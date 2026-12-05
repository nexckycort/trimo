import {
  applyTextTemplate,
  editLinkedTexts,
  TEXT_TEMPLATES,
  type TextOverlay,
  type TextTemplate,
  type TextTemplateId,
  textTemplateOf,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { memo, useCallback } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useSelectedText, useTool } from '../tools/tool-context'
import { fontFace } from './fonts'

export function TextTemplatesPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <TemplateList text={text} />
}

function TemplateList({ text }: { text: TextOverlay }) {
  const styles = useStyles()
  const { edit } = useTool()
  const textId = text.id
  const choose = useCallback(
    (templateId: TextTemplateId) => {
      void Haptics.selectionAsync()
      edit((project) =>
        editLinkedTexts(project, textId, (next, id) =>
          applyTextTemplate(next, id, templateId)
        )
      )
    },
    [edit, textId]
  )
  const selected = textTemplateOf(text)
  return (
    <View style={styles.panel}>
      <FlatList
        horizontal
        data={TEXT_TEMPLATES}
        extraData={`${selected}:${text.text}`}
        keyExtractor={templateKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <TemplateOption
            template={item}
            sample={text.text}
            selected={item.id === selected}
            onSelect={choose}
          />
        )}
      />
    </View>
  )
}

const TemplateOption = memo(function TemplateOption({
  template,
  sample,
  selected,
  onSelect,
}: {
  template: TextTemplate
  sample: string
  selected: boolean
  onSelect: (templateId: TextTemplateId) => void
}) {
  const styles = useStyles()
  const label = strings.textTemplates.names[template.id]
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => onSelect(template.id)}
      style={styles.option}
    >
      <View style={[styles.tile, selected && styles.selected]}>
        <View style={template.background ? styles.box : null}>
          <Text
            style={[styles.sample, fontFace(template.font), looks[template.id]]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            allowFontScaling={false}
          >
            {sample}
          </Text>
        </View>
      </View>
      <Text
        style={[styles.label, selected && styles.selectedLabel]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  )
})

const templateKey = (template: TextTemplate) => template.id

const looks = StyleSheet.create(
  Object.fromEntries(
    TEXT_TEMPLATES.map((template) => [
      template.id,
      {
        color: template.color,
        textShadowColor: template.stroke?.color ?? 'rgba(0,0,0,0.65)',
        textShadowRadius: template.stroke || template.shadow ? 3 : 0,
        textShadowOffset: { width: 0, height: template.stroke ? 0 : 1 },
      },
    ])
  )
)

const useStyles = createStyles((colors) => ({
  panel: { paddingBottom: Spacing.md },
  options: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  option: { alignItems: 'center', gap: Spacing.xs, width: 92 },
  tile: {
    width: 92,
    height: 56,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    backgroundColor: colors.muted,
  },
  selected: { borderColor: colors.primary },
  box: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sample: { fontSize: 18 },
  label: { color: colors.mutedForeground, fontSize: 11 },
  selectedLabel: { color: colors.foreground },
}))
