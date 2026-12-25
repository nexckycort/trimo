import { layerText, type TextBlockLayer, textBlockBounds } from '@trimo/core'
import { media } from '@trimo/theme'
import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import { FontText } from './font-text'
import { TILE_HEIGHT, TileFrame } from './template-tile'

const WIDTH = 116
const FILLED_WIDTH = WIDTH - 14
const FILLED_HEIGHT = TILE_HEIGHT - 12
const REACH = 400

export function BlockTile({
  layers,
  ...frame
}: Omit<ComponentProps<typeof TileFrame>, 'children' | 'width'> & {
  layers: readonly TextBlockLayer[]
}) {
  const bounds = textBlockBounds(layers)
  const scale = Math.min(
    FILLED_WIDTH / (bounds.right - bounds.left),
    FILLED_HEIGHT / (bounds.bottom - bounds.top)
  )
  const left = WIDTH / 2 - ((bounds.left + bounds.right) / 2) * scale
  const top = TILE_HEIGHT / 2 - ((bounds.top + bounds.bottom) / 2) * scale
  return (
    <TileFrame {...frame} width={WIDTH}>
      <View style={styles.stage}>
        {layers.map((layer) => (
          <LayerSample
            key={`${layer.x},${layer.y},${layer.size}`}
            layer={layer}
            x={left + layer.x * scale}
            y={top + layer.y * scale}
            size={layer.size * scale}
          />
        ))}
      </View>
    </TileFrame>
  )
}

function LayerSample({
  layer,
  x,
  y,
  size,
}: {
  layer: TextBlockLayer
  x: number
  y: number
  size: number
}) {
  const look = layerText(layer)
  const lines = look.box?.lines
    ? keyedLines(look.text)
    : [{ key: look.text, line: look.text }]
  return (
    <View
      style={[
        styles.layer,
        {
          left: x - REACH / 2,
          top: y - REACH / 2,
          transform: [{ rotate: `${layer.rotation}deg` }],
        },
      ]}
    >
      {lines.map(({ key, line }) => (
        <View
          key={key}
          style={
            look.background
              ? {
                  backgroundColor: look.box?.color ?? media.dim,
                  borderRadius: (look.box?.radius ?? 0.25) * size,
                  paddingHorizontal: 0.4 * size,
                  paddingVertical: 0.2 * size,
                }
              : null
          }
        >
          <FontText
            font={look.font}
            style={[
              styles.words,
              {
                color: layer.color,
                fontSize: size,
                textShadowColor: layer.stroke?.color ?? media.textShadow,
                textShadowRadius: layer.stroke || layer.shadow ? 2 : 0,
              },
            ]}
            allowFontScaling={false}
          >
            {line}
          </FontText>
        </View>
      ))}
    </View>
  )
}

const keyedLines = (text: string) =>
  text.split('\n').map((line, index, lines) => ({
    key: lines.slice(0, index + 1).join('\n'),
    line,
  }))

const styles = StyleSheet.create({
  stage: { ...StyleSheet.absoluteFill, backgroundColor: media.frame },
  layer: {
    position: 'absolute',
    width: REACH,
    height: REACH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { textAlign: 'center', includeFontPadding: false },
})
