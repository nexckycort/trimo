import { useEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { Progress } from '@/components/ui/progress'

export function ArchiveProgress({
  label,
}: {
  label: (percent: number) => string
}) {
  const progress = useSharedValue(0)

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onArchiveProgress', (event) =>
      progress.set(event.progress)
    )
    return () => subscription.remove()
  }, [progress])

  return <Progress value={progress} label={label} />
}
