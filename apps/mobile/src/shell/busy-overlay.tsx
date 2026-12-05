import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { strings } from '@/i18n/strings'
import { useBusy } from '@/lib/busy'

export function BusyOverlay() {
  const busy = useBusy((state) => state.pending > 0 || state.openingEditor)
  return <LoadingOverlay open={busy} label={strings.common.loading} />
}
