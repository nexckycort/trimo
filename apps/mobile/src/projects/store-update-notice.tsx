import { Linking } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { HomeNotice } from './home-notice'
import { postponeStoreUpdate, storeListing } from './store-update-store'

const copy = strings.storeUpdate

export function StoreUpdateNotice() {
  return (
    <HomeNotice testID='store-update' title={copy.title}>
      <Button variant='ghost' size='sm' onPress={postponeStoreUpdate}>
        <ButtonText>{copy.later}</ButtonText>
      </Button>
      <Button size='sm' onPress={openStore}>
        <ButtonText>{copy.update}</ButtonText>
      </Button>
    </HomeNotice>
  )
}

const openStore = () => {
  if (!storeListing) return
  void Linking.openURL(storeListing).catch(() => toast(copy.failed))
}
