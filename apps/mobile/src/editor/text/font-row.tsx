import { Spacing } from '@trimo/theme'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { FavoriteButton } from '../library/favorite-button'
import { FontText } from './font-text'

export const FontRow = memo(function FontRow({
  id,
  label,
  sample,
  selected,
  favorite,
  removable,
  onChoose,
  onToggleFavorite,
  onRemove,
}: {
  id: string
  label: string
  sample: string
  selected: boolean
  favorite: boolean
  removable: boolean
  onChoose: (id: string) => void
  onToggleFavorite: (id: string) => void
  onRemove: (id: string) => void
}) {
  const styles = useStyles()
  return (
    <View style={[styles.row, selected && styles.selected]}>
      <Pressable
        accessibilityRole='radio'
        accessibilityLabel={label}
        accessibilityState={{ checked: selected }}
        testID={`font-${id}`}
        onPress={() => onChoose(id)}
        style={styles.choice}
      >
        <FontText
          font={id}
          style={styles.sample}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {sample}
        </FontText>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      {removable ? (
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.fonts.remove(label)}
          onPress={() => onRemove(id)}
        >
          <ButtonIcon name={REMOVE} />
        </Button>
      ) : null}
      <FavoriteButton
        label={
          favorite
            ? strings.fonts.removeFavorite(label)
            : strings.fonts.addFavorite(label)
        }
        favorite={favorite}
        testID={`font-${id}-favorite`}
        onToggle={() => onToggleFavorite(id)}
      />
    </View>
  )
})

const REMOVE = { ios: 'trash', android: 'delete', web: 'delete' } as const

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  selected: { backgroundColor: colors.muted },
  choice: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 60,
    paddingHorizontal: Spacing.sm,
  },
  sample: { color: colors.foreground, fontSize: 21 },
  label: { color: colors.mutedForeground, fontSize: 11 },
}))
