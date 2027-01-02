import * as Updates from 'expo-updates'
import { useState } from 'react'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { flushSave } from '@/lib/save-queue'
import { checkForUpdates } from '@/settings/update-check'
import { HomeNotice } from './home-notice'
import { createUpdateRecheck } from './update-recheck'
import { useHomeReturn } from './use-home-return'

const copy = strings.updateReady

const recheck = createUpdateRecheck(
  () => checkForUpdates(Updates, () => {}),
  Date.now()
)

export function UpdateReadyNotice() {
  const { isUpdatePending } = Updates.useUpdates()
  const [dismissed, setDismissed] = useState(false)
  useHomeReturn(Updates.isEnabled && !isUpdatePending ? recheck : null)

  if (!isUpdatePending || dismissed) return null
  return (
    <HomeNotice testID='update-ready' title={copy.title}>
      <Button variant='ghost' size='sm' onPress={() => setDismissed(true)}>
        <ButtonText>{copy.later}</ButtonText>
      </Button>
      <Button size='sm' onPress={() => void restart()}>
        <ButtonText>{copy.restart}</ButtonText>
      </Button>
    </HomeNotice>
  )
}

const restart = () =>
  flushSave()
    .then(() => Updates.reloadAsync())
    .catch((error: unknown) => {
      reportError(error, { area: 'update-ready.restart' })
      toast(copy.failed)
    })
