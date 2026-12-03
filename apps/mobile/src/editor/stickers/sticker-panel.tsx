import { addOverlay } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Image, Pressable, StyleSheet, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { useTool } from '../tools/tool-context'
import { type Sticker, STICKERS, stickerMedia } from './stickers'

export function StickerPanel() {
  const { edit, playheadUs, select, closePanel } = useTool()

  const place = async (sticker: Sticker) => {
    const atUs = playheadUs.get()
    const asset = await stickerMedia(sticker)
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

const styles = StyleSheet.create({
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
    backgroundColor: Colors.surfaceRaised,
  },
  image: { width: '100%', height: '100%' },
})
