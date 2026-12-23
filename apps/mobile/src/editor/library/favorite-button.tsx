import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Button } from '@/components/ui/button'
import { useColors } from '@/theme/use-theme'

export function FavoriteButton({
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
  const colors = useColors()
  return (
    <Button
      variant='ghost'
      size='icon'
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ selected: favorite }}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        onToggle()
      }}
    >
      <SymbolView
        name={favorite ? FAVORITE : NOT_FAVORITE}
        size={20}
        tintColor={favorite ? colors.tint : colors.mutedForeground}
      />
    </Button>
  )
}

const FAVORITE = { ios: 'star.fill', android: 'star', web: 'star' } as const

const NOT_FAVORITE = {
  ios: 'star',
  android: 'star_border',
  web: 'star_border',
} as const
