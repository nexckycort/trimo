export const SOCIAL_LAYOUTS = ['tiktok', 'reels', 'shorts'] as const

export type SocialLayout = (typeof SOCIAL_LAYOUTS)[number]
