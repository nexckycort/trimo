import { useFlag } from '@nexckycort/nexo/react'
import { nativeApplicationVersion } from 'expo-application'
import { File, Paths } from 'expo-file-system'
import { useIsFocused } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, Platform, ScrollView } from 'react-native'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { language, strings } from '@/i18n/strings'
import { useBusy } from '@/lib/busy'
import { reportAndReturn } from '@/lib/nexo'
import { postponed, storeUpdate } from './store-update'

const copy = strings.storeUpdate
const prefix =
  Platform.OS === 'ios' ? 'store-update-ios' : 'store-update-android'
const reminder = () => new File(Paths.document, 'store-update.txt')
let dismissed = ''

export function StoreUpdateDialog() {
  const focused = useIsFocused()
  const enabled = useFlag('store-update')
  const version = useFlag(`${prefix}-version`)
  const notes = useFlag(`${prefix}-${language}`)
  const busy = useBusy((state) => state.openingEditor || state.pending > 0)
  const update = storeUpdate(
    enabled,
    Platform.OS,
    nativeApplicationVersion,
    version,
    notes
  )
  if (!focused || busy || !update) return null
  return <UpdateNotice key={version} {...update} />
}

function UpdateNotice({
  version,
  notes,
  url,
}: NonNullable<ReturnType<typeof storeUpdate>>) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (dismissed === version) return
    const check = async () => {
      const file = reminder()
      return !file.exists || !postponed(await file.text(), version, Date.now())
    }
    void check()
      .then(setOpen)
      .catch(reportAndReturn('store-update.read', false))
  }, [version])

  const dismiss = () => {
    dismissed = version
    setOpen(false)
    void saveReminder(version).catch(
      reportAndReturn('store-update.write', undefined)
    )
  }
  const update = () => {
    void Linking.openURL(url).catch(() => toast(copy.failed))
  }

  return (
    <AlertDialog open={open} onOpenChange={dismiss}>
      <AlertDialogContent>
        <ScrollView>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.title(version)}</AlertDialogTitle>
            <AlertDialogDescription>{notes}</AlertDialogDescription>
          </AlertDialogHeader>
        </ScrollView>
        <AlertDialogAction onPress={update}>
          <ButtonText>{copy.update}</ButtonText>
        </AlertDialogAction>
        <AlertDialogCancel>
          <ButtonText>{copy.later}</ButtonText>
        </AlertDialogCancel>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const saveReminder = async (version: string) => {
  await reminder().write(`${version}:${Date.now()}`)
}
