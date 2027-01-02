import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { useEditor } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { busyWhile } from '@/lib/busy'
import { saveTemplateFrom } from './templates-store'

export function SaveTemplateButton() {
  return (
    <Button variant='secondary' onPress={saveAsTemplate}>
      <ButtonIcon name={TEMPLATE} />
      <ButtonText>{strings.templates.saveAsTemplate}</ButtonText>
    </Button>
  )
}

const saveAsTemplate = async () => {
  const template = await busyWhile(() =>
    saveTemplateFrom(useEditor.getState().history.present)
  )
  toast(strings.templates.saved(template.name))
}

const TEMPLATE = {
  ios: 'rectangle.stack.badge.plus',
  android: 'dashboard_customize',
  web: 'dashboard_customize',
} as const
