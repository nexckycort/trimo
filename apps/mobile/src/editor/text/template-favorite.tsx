import { media } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable } from 'react-native'
import { strings } from '@/i18n/strings'
import { templateBadge } from './template-badge'

export function TemplateFavorite({
  label,
  favorite,
  testID,
  onToggle,
}: {
  label: string
  favorite: boolean
  testID: string
  onToggle: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={
        favorite
          ? strings.textTemplates.removeFavorite(label)
          : strings.textTemplates.addFavorite(label)
      }
      accessibilityState={{ selected: favorite }}
      testID={testID}
      hitSlop={8}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        onToggle()
      }}
      style={templateBadge.corner}
    >
      <SymbolView
        name={favorite ? FAVORITE : NOT_FAVORITE}
        size={14}
        tintColor={media.foreground}
      />
    </Pressable>
  )
}

const FAVORITE = { ios: 'star.fill', android: 'star', web: 'star' } as const

const NOT_FAVORITE = {
  ios: 'star',
  android: 'star_border',
  web: 'star_border',
} as const
