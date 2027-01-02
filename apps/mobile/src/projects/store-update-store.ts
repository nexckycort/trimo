import { nativeApplicationVersion } from 'expo-application'
import { File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'
import { create } from 'zustand'
import { reportAndReturn } from '@/lib/nexo'
import {
  decodeRelease,
  publishedVersion,
  type Release,
  shouldOffer,
  storeFor,
} from './store-update'
import { createUpdateRecheck } from './update-recheck'

const store = storeFor(Platform.OS)

const lookupUrl = process.env.EXPO_PUBLIC_STORE_LOOKUP_URL ?? store?.lookup

export const storeListing = store?.listing

const releaseFile = () => new File(Paths.document, 'store-update.json')

const savedRelease = () => {
  const file = releaseFile()
  return file.exists ? decodeRelease(file.textSync()) : null
}

const withOffer = (release: Release | null) => ({
  release,
  offered: shouldOffer(release, nativeApplicationVersion, Date.now()),
})

export const useStoreUpdate = create(() => withOffer(savedRelease()))

const keep = (release: Release) => {
  useStoreUpdate.setState(withOffer(release))
  void saveRelease(release).catch(
    reportAndReturn('store-update.write', undefined)
  )
}

const saveRelease = async (release: Release) => {
  await releaseFile().write(JSON.stringify(release))
}

export const postponeStoreUpdate = () => {
  const { release } = useStoreUpdate.getState()
  if (release) keep({ ...release, postponedAt: Date.now() })
}

export const recheckStore = createUpdateRecheck(async () => {
  if (!lookupUrl) return
  const response = await fetch(lookupUrl)
  if (!response.ok) throw new Error(`Store lookup failed: ${response.status}`)
  const version = publishedVersion(await response.text())
  if (!version) throw new Error('The store did not report a version')
  if (version !== useStoreUpdate.getState().release?.version) keep({ version })
}, 0)
