import { SOCIAL_PREVIEW_LAYOUTS } from '@trimo/agent'

export const SOCIAL_LAYOUTS = SOCIAL_PREVIEW_LAYOUTS
export type SocialLayout = (typeof SOCIAL_LAYOUTS)[number]

const CHROME = {
  tiktok: { railBottom: 18, captionBottom: 5, avatarOnRail: true },
  reels: { railBottom: 8, captionBottom: 4, avatarOnRail: false },
  shorts: { railBottom: 14, captionBottom: 6, avatarOnRail: false },
}

export function socialGeometry(
  layout: SocialLayout,
  width: number,
  height: number
) {
  if (width <= 0 || height <= width) return null
  const chrome = CHROME[layout]
  return {
    ...chrome,
    aspect: width / height,
    railRight: 2.5,
    railGap: 4,
    icon: 8,
    label: 3.4,
    avatar: chrome.avatarOnRail ? 10 : 7,
    captionLeft: 3.5,
    captionRight: 20,
    captionGap: 1.5,
  }
}
