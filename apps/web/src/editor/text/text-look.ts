import type { TextOverlay } from '@trimo/core'
import { media } from '@trimo/theme'
import type { CSSProperties } from 'react'
import { fontStyle } from './fonts'

type Look = Pick<TextOverlay, 'font' | 'color' | 'stroke' | 'shadow'>

export const textLookStyle = (look: Look): CSSProperties => ({
  ...fontStyle(look.font),
  color: look.color,
  paintOrder: 'stroke fill',
  WebkitTextStroke: look.stroke
    ? `${look.stroke.width * 2}em ${look.stroke.color}`
    : undefined,
  textShadow: look.shadow ? `0 0.05em 0.15em ${media.textShadow}` : undefined,
})

export const textBoxStyle: CSSProperties = {
  backgroundColor: media.dim,
  borderRadius: 6,
  padding: '2px 6px',
}

export const textTileStyle: CSSProperties = { backgroundColor: media.frame }
