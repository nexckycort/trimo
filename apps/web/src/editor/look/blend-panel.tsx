import { BlendMode, setOverlayBlend } from '@trimo/core'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useSelectedOverlay } from '../tools/tool-hooks'

export function BlendPanel() {
  const overlay = useSelectedOverlay()
  if (!overlay) return null
  return (
    <ToggleGroup
      type='single'
      aria-label={strings.look.blend}
      value={overlay.blend ?? 'normal'}
      onValueChange={(value) => {
        const blend = BlendMode.literals.find((mode) => mode === value)
        if (blend)
          edit((project) => setOverlayBlend(project, overlay.id, blend))
      }}
      orientation='vertical'
      className='w-full flex-col items-stretch'
    >
      {BlendMode.literals.map((mode) => (
        <ToggleGroupItem
          key={mode}
          value={mode}
          className='justify-start border-t border-l-0 first:rounded-t-md first:rounded-l-none first:border-t-0 last:rounded-b-md last:rounded-r-none'
        >
          {strings.look.blends[mode]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
