import { media } from '@trimo/theme'
import { StyleSheet } from 'react-native'

const SIZE = 22

export const templateBadge = StyleSheet.create({
  corner: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.scrim,
  },
})
