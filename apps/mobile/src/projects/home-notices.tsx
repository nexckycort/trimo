import { StoreUpdateNotice } from './store-update-notice'
import { recheckStore, useStoreUpdate } from './store-update-store'
import { UpdateReadyNotice } from './update-ready-notice'
import { useHomeReturn } from './use-home-return'

export function HomeNotices() {
  const offered = useStoreUpdate((state) => state.offered)
  useHomeReturn(recheckStore)
  return offered ? <StoreUpdateNotice /> : <UpdateReadyNotice />
}
