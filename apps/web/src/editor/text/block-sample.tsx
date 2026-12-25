import { layerText, type TextBlockLayer, textBlockBounds } from '@trimo/core'
import { media } from '@trimo/theme'
import type { CSSProperties } from 'react'
import { textLookStyle, textTileStyle } from './text-look'

const FILLED_WIDTH = 90
const FILLED_HEIGHT = 54

export function BlockSample({ layers }: { layers: readonly TextBlockLayer[] }) {
  const bounds = textBlockBounds(layers)
  const width = bounds.right - bounds.left
  const height = bounds.bottom - bounds.top
  const scale = Math.min(FILLED_WIDTH / width, FILLED_HEIGHT / height)
  const centerX = (bounds.left + bounds.right) / 2
  const centerY = (bounds.top + bounds.bottom) / 2
  return (
    <span
      aria-hidden
      className='@container relative block aspect-5/3 w-full overflow-hidden rounded-md'
      style={textTileStyle}
    >
      {layers.map((layer) => {
        const look = layerText(layer)
        return (
          <span
            key={`${layer.x},${layer.y},${layer.size}`}
            className='absolute w-max text-center whitespace-pre'
            style={{
              ...textLookStyle({ ...look, ...layer }),
              ...(look.background ? boxStyle(look.box) : null),
              left: `calc(50% + ${(layer.x - centerX) * scale}cqw)`,
              top: `calc(50% + ${(layer.y - centerY) * scale}cqw)`,
              fontSize: `${layer.size * scale}cqw`,
              lineHeight: 'normal',
              transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
              WebkitTextStroke: layer.stroke
                ? `${layer.stroke.width}em ${layer.stroke.color}`
                : undefined,
            }}
          >
            {look.text}
          </span>
        )
      })}
    </span>
  )
}

const boxStyle = (
  box: { color: string; radius: number } | undefined
): CSSProperties => ({
  backgroundColor: box?.color ?? media.dim,
  borderRadius: `${box?.radius ?? 0.25}em`,
  padding: '0.2em 0.4em',
})
