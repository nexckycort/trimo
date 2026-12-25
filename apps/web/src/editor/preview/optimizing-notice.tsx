import { useSelector } from '@tanstack/react-store'
import { isBuildingProxies, proxyPercent } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { proxyProgress } from '@/media/proxy-queue'
import { editorStore } from '../editor-store'

export function OptimizingNotice() {
  const assets = useSelector(
    editorStore,
    (state) => state.history.present.assets
  )
  const building = useSelector(proxyProgress, (progress) =>
    isBuildingProxies(Object.values(assets), progress)
  )
  const percent = useSelector(proxyProgress, (progress) =>
    proxyPercent(Object.values(assets), progress)
  )
  if (!building) return null
  return (
    <div
      role='progressbar'
      aria-label={strings.editor.optimizingMedia}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className='pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-scrim px-3 py-1.5 text-xs text-media-foreground'
    >
      <svg viewBox='0 0 20 20' className='size-4 -rotate-90 fill-none'>
        <circle
          cx='10'
          cy='10'
          r='8'
          strokeWidth='3'
          className='stroke-border'
        />
        <circle
          cx='10'
          cy='10'
          r='8'
          strokeWidth='3'
          strokeLinecap='round'
          pathLength={100}
          strokeDasharray='100'
          strokeDashoffset={100 - percent}
          className='stroke-primary transition-[stroke-dashoffset]'
        />
      </svg>
      {strings.editor.optimizingMedia}
    </div>
  )
}
