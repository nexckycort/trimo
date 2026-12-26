import type { Asset } from '@trimo/core'
import { memo } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { FILM_FRAMES, useFilmstrip } from './use-filmstrip'

export const Filmstrip = memo(function Filmstrip({ asset }: { asset: Asset }) {
  const frames = useFilmstrip(asset)
  return (
    <View style={styles.row}>
      {SLOTS.map((slot) => (
        <View key={slot} style={styles.cell}>
          {frames[slot] ? (
            <Image
              source={{ uri: frames[slot] }}
              resizeMode='cover'
              fadeDuration={150}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
      ))}
    </View>
  )
})

const SLOTS = Array.from({ length: FILM_FRAMES }, (_, index) => index)

const styles = StyleSheet.create({
  row: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  cell: { flex: 1, overflow: 'hidden' },
})
