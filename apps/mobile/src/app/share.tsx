import { useLocalSearchParams } from 'expo-router'
import { ShareScreen } from '@/shared-media/share-screen'

export default function ShareRoute() {
  const params = useLocalSearchParams<{ media: string }>()
  return <ShareScreen key={params.media} media={params.media} />
}
