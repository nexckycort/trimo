import {
  CAPTION_STYLE_IDS,
  captionHighlightOf,
  captionLookOf,
  type CaptionStyle,
  captionStyleOf,
  highlightCaptions,
  restyleCaptions,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { memo } from 'react'
import { FlatList, StyleSheet, Text } from 'react-native'
import { SwatchRow } from '@/brand/swatch-row'
import { strings } from '@/i18n/strings'
import { TemplateTile } from '../text/template-tile'
import { useTool, useToolState } from '../tools/tool-context'
import { chooseCaptions, useCaptions } from './captions-store'

export function CaptionStylePicker() {
  const { edit } = useTool()
  const applied = useToolState((state) => captionStyleOf(state.project))
  const chosen = useCaptions((state) => state.style)
  const running = useCaptions((state) => state.running)
  const choose = (style: CaptionStyle) => {
    if (running) return
    void Haptics.selectionAsync()
    chooseCaptions({ style, placement: null })
    edit((project) => restyleCaptions(project, style))
  }
  return (
    <FlatList
      horizontal
      data={CAPTION_STYLE_IDS}
      keyExtractor={styleKey}
      accessibilityLabel={strings.captions.style}
      showsHorizontalScrollIndicator={false}
      style={styles.bleed}
      contentContainerStyle={styles.options}
      renderItem={({ item }) => (
        <StyleOption
          style={item}
          selected={item === (applied ?? chosen)}
          onSelect={choose}
        />
      )}
    />
  )
}

const StyleOption = memo(function StyleOption({
  style,
  selected,
  onSelect,
}: {
  style: CaptionStyle
  selected: boolean
  onSelect: (style: CaptionStyle) => void
}) {
  const look = captionLookOf(style)
  return (
    <TemplateTile
      look={look}
      sample={<Sample color={look.highlight} />}
      label={strings.captions.styles[style]}
      selected={selected}
      testID={`caption-style-${style}`}
      onPress={() => onSelect(style)}
    />
  )
})

export function CaptionHighlightRow() {
  const { edit } = useTool()
  const highlight = useToolState((state) => captionHighlightOf(state.project))
  if (!highlight) return null
  return (
    <SwatchRow
      label={strings.captions.highlight}
      value={highlight}
      onChange={(color) => edit((project) => highlightCaptions(project, color))}
    />
  )
}

function Sample({ color }: { color: string | undefined }) {
  if (!color) return strings.captions.sample
  return (
    <>
      {SAMPLE.slice(0, -1).join(' ')}{' '}
      <Text style={{ color }}>{SAMPLE.at(-1)}</Text>
    </>
  )
}

const SAMPLE = strings.captions.sample.split(' ')

const styleKey = (style: CaptionStyle) => style

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -Spacing.lg, flexGrow: 0 },
  options: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
})
