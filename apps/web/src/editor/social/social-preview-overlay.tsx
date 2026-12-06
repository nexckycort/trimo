import BookmarkIcon from '~icons/material-symbols/bookmark'
import ChatIcon from '~icons/material-symbols/chat-bubble'
import FavoriteIcon from '~icons/material-symbols/favorite'
import MoreIcon from '~icons/material-symbols/more-horiz'
import MusicIcon from '~icons/material-symbols/music-note'
import ShareIcon from '~icons/material-symbols/share'
import { strings } from '@/i18n/strings'
import { useToolState } from '../tools/tool-hooks'
import { socialGeometry, type SocialLayout } from './social-geometry'
import { useSocialLayout } from './social-store'

const rail = {
  tiktok: [
    { id: 'like', icon: FavoriteIcon, count: '12K' },
    { id: 'comment', icon: ChatIcon, count: '345' },
    { id: 'save', icon: BookmarkIcon, count: '1.2K' },
    { id: 'share', icon: ShareIcon, count: '89' },
  ],
  reels: [
    { id: 'like', icon: FavoriteIcon, count: '12K' },
    { id: 'comment', icon: ChatIcon, count: '345' },
    { id: 'share', icon: ShareIcon, count: '89' },
    { id: 'more', icon: MoreIcon, count: null },
  ],
  shorts: [
    { id: 'like', icon: FavoriteIcon, count: '12K' },
    { id: 'comment', icon: ChatIcon, count: '345' },
    { id: 'share', icon: ShareIcon, count: null },
    { id: 'more', icon: MoreIcon, count: null },
  ],
} satisfies Record<
  SocialLayout,
  readonly { id: string; icon: typeof FavoriteIcon; count: string | null }[]
>

export function SocialPreviewOverlay() {
  const canvas = useToolState((state) => state.project.canvas)
  const layout = useSocialLayout()
  if (layout === 'off') return null
  const box = socialGeometry(layout, canvas.width, canvas.height)
  if (!box) return null

  const avatar = (
    <span
      className='shrink-0 rounded-full border border-media-foreground bg-media-muted-foreground'
      style={{ width: `${box.avatar}cqw`, height: `${box.avatar}cqw` }}
    />
  )

  return (
    <div
      aria-hidden
      className='pointer-events-none absolute inset-0 grid place-items-center [container-type:size]'
    >
      <div
        className='relative [container-type:inline-size] overflow-hidden'
        style={{
          width: `min(100cqw, ${box.aspect * 100}cqh)`,
          aspectRatio: box.aspect,
        }}
      >
        <div
          className='absolute inset-0 leading-tight text-media-foreground drop-shadow-[0_0_3px] drop-shadow-media-scrim'
          style={{ fontSize: `${box.label}cqw` }}
        >
          <div
            className='absolute flex flex-col items-center'
            style={{
              bottom: `${box.railBottom}%`,
              right: `${box.railRight}cqw`,
              gap: `${box.railGap}cqw`,
            }}
          >
            {box.avatarOnRail ? avatar : null}
            {rail[layout].map((item) => (
              <div key={item.id} className='flex flex-col items-center'>
                <item.icon
                  style={{ width: `${box.icon}cqw`, height: `${box.icon}cqw` }}
                />
                {item.count ? <span>{item.count}</span> : null}
              </div>
            ))}
          </div>
          <div
            className='absolute flex flex-col'
            style={{
              bottom: `${box.captionBottom}%`,
              left: `${box.captionLeft}cqw`,
              right: `${box.captionRight}cqw`,
              gap: `${box.captionGap}cqw`,
            }}
          >
            <div className='flex items-center gap-[2cqw]'>
              {box.avatarOnRail ? null : avatar}
              <span className='font-bold'>{strings.socialPreview.name}</span>
              {box.avatarOnRail ? null : (
                <span className='rounded-[1.5cqw] border border-media-foreground px-[2cqw]'>
                  {strings.socialPreview.follow}
                </span>
              )}
            </div>
            <span className='line-clamp-2'>
              {strings.socialPreview.description}
            </span>
            <div className='flex items-center gap-[1.5cqw]'>
              <MusicIcon />
              <span className='truncate'>{strings.socialPreview.sound}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
