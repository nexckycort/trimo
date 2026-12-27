import type { FilterKind } from '@trimo/core'
import { FILTER_GRADIENTS } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'

export function FilterSwatch({ kind }: { kind: FilterKind }) {
  return <View style={swatches[kind]} />
}

const swatch = (from: string, to: string) => ({
  ...StyleSheet.absoluteFill,
  backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
})

const swatches = StyleSheet.create({
  mono: swatch(...FILTER_GRADIENTS.mono),
  sepia: swatch(...FILTER_GRADIENTS.sepia),
  vivid: swatch(...FILTER_GRADIENTS.vivid),
  warm: swatch(...FILTER_GRADIENTS.warm),
  cool: swatch(...FILTER_GRADIENTS.cool),
  fade: swatch(...FILTER_GRADIENTS.fade),
  goldenNight: swatch(...FILTER_GRADIENTS.goldenNight),
  highSaturation: swatch(...FILTER_GRADIENTS.highSaturation),
  tealOrange: swatch(...FILTER_GRADIENTS.tealOrange),
  lasVegas: swatch(...FILTER_GRADIENTS.lasVegas),
  orangeGreen: swatch(...FILTER_GRADIENTS.orangeGreen),
  goodNight: swatch(...FILTER_GRADIENTS.goodNight),
})
