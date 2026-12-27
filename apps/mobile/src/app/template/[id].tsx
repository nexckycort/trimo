import type { Picks, Template } from '@trimo/core'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { OpenStatus } from '@/components/open-status'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { loadPicks, loadTemplate } from '@/lib/template-storage'
import { FillTemplateScreen } from '@/templates/fill-template-screen'

export default function TemplateRoute() {
  const params = useLocalSearchParams<{ id: string }>()
  const [opened, setOpened] = useState<
    | { status: 'Loading' | 'Missing' | 'Corrupt' | 'FromNewerVersion' }
    | { status: 'Ok'; template: Template; picks: Picks }
  >({ status: 'Loading' })

  useEffect(() => {
    void Promise.all([loadTemplate(params.id), loadPicks(params.id)])
      .then(([result, picks]) =>
        setOpened(
          result._tag === 'Ok'
            ? { status: 'Ok', template: result.template, picks }
            : { status: result._tag }
        )
      )
      .catch((error: unknown) => {
        reportError(error, { area: 'template-load' })
        setOpened({ status: 'Corrupt' })
      })
  }, [params.id])

  if (opened.status === 'Ok')
    return (
      <FillTemplateScreen template={opened.template} saved={opened.picks} />
    )
  return <OpenStatus status={opened.status} messages={MESSAGES} />
}

const MESSAGES = {
  Missing: strings.templates.missing,
  Corrupt: strings.templates.corrupt,
  FromNewerVersion: strings.templates.fromNewerVersion,
}
