import { AgentError } from '@trimo/agent'
import type { Project } from '@trimo/core'
import { media } from '@trimo/theme'
import { textBoxAt } from '@/editor/preview/preview-hit'
import {
  socialGeometry,
  type SocialLayout,
} from '@/editor/social/social-geometry'

export const socialPreview = (
  project: Project,
  layout: SocialLayout,
  timeUs: number
) => {
  const canvas = project.canvas
  const chrome = socialGeometry(layout, canvas.width, canvas.height)
  if (!chrome)
    throw new AgentError(
      'invalid',
      'Social safe zones require a vertical canvas'
    )
  const railWidth = Math.max(
    chrome.icon,
    chrome.avatarOnRail ? chrome.avatar : 0
  )
  const railHeight =
    chrome.aspect *
    (4 * (chrome.icon + chrome.label * 1.25) +
      3 * chrome.railGap +
      (chrome.avatarOnRail ? chrome.avatar + chrome.railGap : 0))
  const captionHeight =
    chrome.aspect *
    (Math.max(chrome.avatarOnRail ? 0 : chrome.avatar, chrome.label * 1.25) +
      chrome.label * 1.25 * 3 +
      chrome.captionGap * 2)
  const areas = [
    {
      area: 'controls' as const,
      x: 100 - chrome.railRight - railWidth,
      y: Math.max(0, 100 - chrome.railBottom - railHeight),
      width: railWidth,
      height: Math.min(100 - chrome.railBottom, railHeight),
    },
    {
      area: 'caption' as const,
      x: chrome.captionLeft,
      y: Math.max(0, 100 - chrome.captionBottom - captionHeight),
      width: 100 - chrome.captionRight - chrome.captionLeft,
      height: Math.min(100 - chrome.captionBottom, captionHeight),
    },
  ]
  const warnings = project.texts.flatMap((text) => {
    if (timeUs < text.startUs || timeUs >= text.endUs) return []
    const target = {
      text,
      lines: text.text.split('\n').map((line) => line.length),
    }
    const box = textBoxAt(target, timeUs, canvas)
    if (box.opacity <= 0.05) return []
    const radians = (box.rotation * Math.PI) / 180
    const width =
      ((Math.abs(Math.cos(radians)) * box.width +
        Math.abs(Math.sin(radians)) * box.height) *
        100) /
      canvas.width
    const height =
      ((Math.abs(Math.cos(radians)) * box.height +
        Math.abs(Math.sin(radians)) * box.width) *
        100) /
      canvas.height
    const x = (box.x * 100) / canvas.width - width / 2
    const y = (box.y * 100) / canvas.height - height / 2
    return areas.flatMap((area) =>
      x < area.x + area.width &&
      x + width > area.x &&
      y < area.y + area.height &&
      y + height > area.y
        ? [{ textId: text.id, area: area.area }]
        : []
    )
  })
  return { layout, timeUs, areas, warnings }
}

export const drawSocialPreview = (
  canvas: OffscreenCanvas,
  context: OffscreenCanvasRenderingContext2D,
  preview: ReturnType<typeof socialPreview>
) => {
  context.fillStyle = media.scrim
  context.strokeStyle = media.guide
  context.lineWidth = Math.max(1, canvas.width / 400)
  context.setLineDash([5, 4])
  preview.areas.forEach((area) => {
    const x = (area.x * canvas.width) / 100
    const y = (area.y * canvas.height) / 100
    const width = (area.width * canvas.width) / 100
    const height = (area.height * canvas.height) / 100
    context.fillRect(x, y, width, height)
    context.strokeRect(x, y, width, height)
  })
}
