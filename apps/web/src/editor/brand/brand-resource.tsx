import type { BrandMedia } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { useOpfsUrl } from '@/storage/use-opfs-url'
import { brandMediaPath } from './brand-store'

export function BrandResource({ item }: { item: BrandMedia }) {
  const url = useOpfsUrl(brandMediaPath(item.file), item.id)
  return url ? (
    <img
      className='size-12 object-contain'
      src={url}
      alt={strings.brand.sections[item.category]}
      loading='lazy'
    />
  ) : (
    <span className='text-xs'>{strings.brand.sections[item.category]}</span>
  )
}
