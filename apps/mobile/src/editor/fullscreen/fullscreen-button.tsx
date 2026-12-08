import { Button, ButtonIcon } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { setPreviewFullscreen, usePreviewFullscreen } from './fullscreen-store'

export function FullscreenButton() {
  const fullscreen = usePreviewFullscreen()
  return (
    <Button
      variant='ghost'
      size='icon'
      accessibilityLabel={
        fullscreen ? strings.editor.exitFullscreen : strings.editor.fullscreen
      }
      onPress={() => setPreviewFullscreen(!fullscreen)}
    >
      <ButtonIcon name={fullscreen ? EXIT : ENTER} />
    </Button>
  )
}

const ENTER = {
  ios: 'arrow.up.left.and.arrow.down.right',
  android: 'fullscreen',
  web: 'fullscreen',
} as const
const EXIT = {
  ios: 'arrow.down.right.and.arrow.up.left',
  android: 'fullscreen_exit',
  web: 'fullscreen_exit',
} as const
