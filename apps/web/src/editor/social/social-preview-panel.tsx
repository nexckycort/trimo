import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { useToolState } from '../tools/tool-hooks'
import { SOCIAL_LAYOUTS } from './social-geometry'
import { setSocialLayout, useSocialLayout } from './social-store'

const OPTIONS = ['off', ...SOCIAL_LAYOUTS] as const

export function SocialPreviewPanel() {
  const layout = useSocialLayout()
  const vertical = useToolState(
    (state) => state.project.canvas.height > state.project.canvas.width
  )
  return (
    <div className='flex flex-col gap-3'>
      <ToggleGroup
        type='single'
        value={layout}
        aria-label={strings.socialPreview.title}
        onValueChange={(value) => {
          const option = OPTIONS.find((item) => item === value)
          if (option) setSocialLayout(option)
        }}
      >
        {OPTIONS.map((option) => (
          <ToggleGroupItem key={option} value={option}>
            {strings.socialPreview.layouts[option]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {vertical ? null : (
        <p className='text-sm text-muted-foreground'>
          {strings.socialPreview.verticalOnly}
        </p>
      )}
    </div>
  )
}
