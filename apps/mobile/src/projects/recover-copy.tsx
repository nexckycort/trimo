import { copyProject, type Project } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { saveProject } from '@/lib/project-storage'

export function RecoverCopy({ previous }: { previous: Project }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const recover = async () => {
    if (saving) return
    setSaving(true)
    const id = randomUUID()
    try {
      await saveProject(
        copyProject(previous, {
          id,
          name: previous.name + ' · ' + strings.editor.recoveredCopy,
          now: Date.now(),
        })
      )
    } catch {
      setSaving(false)
      Alert.alert(strings.projects.saveFailed)
      return
    }
    router.replace({ pathname: '/editor/[id]', params: { id } })
  }
  return (
    <Button disabled={saving} onPress={() => void recover()}>
      <ButtonText>{strings.editor.recoverPrevious}</ButtonText>
    </Button>
  )
}
