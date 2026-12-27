import { addOverlay } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { Image, Pressable, View } from 'react-native'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { createStyles } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import { type Sticker, STICKERS, stickerMedia } from './stickers'

export function StickerPanel() {
  const styles = useStyles()
  const { edit, playheadUs, select, closePanel } = useTool()

  const place = async (sticker: Sticker) => {
    const atUs = playheadUs.get()
    const asset = await stickerMedia(sticker).catch((error) => {
      reportError(error, { area: 'sticker' })
      toast(strings.stickers.failed)
      return null
    })
    if (!asset) return
    const overlayId = randomUUID()
    edit((project) => addOverlay(project, asset, overlayId, atUs))
    closePanel()
    select({ scope: 'overlay', id: overlayId })
  }

  return (
    <View style={styles.grid}>
      {STICKERS.map((sticker) => (
        <Pressable
          key={sticker.name}
          accessibilityRole='button'
          accessibilityLabel={sticker.label}
          onPress={() => void place(sticker)}
          style={styles.cell}
        >
          <Image
            source={sticker.source}
            resizeMode='contain'
            style={styles.image}
          />
        </Pressable>
      ))}
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  cell: {
    width: 56,
    height: 56,
    padding: Spacing.xs,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors.muted,
  },
  image: { width: '100%', height: '100%' },
}))
