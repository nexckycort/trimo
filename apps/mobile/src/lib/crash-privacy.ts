import type { CrashClient } from '@nexckycort/nexo/react-native'

const LOCATION =
  /(?:\b\w+:\/\/|(?<![\w.])\/(?:data|storage|sdcard|mnt|private|var|Users)\/).*?(?=: |$)/gm
const QUOTED = /"[^"]*"/g

export const withoutUserContent = (text: string) =>
  text.replace(LOCATION, '<uri>').replace(QUOTED, '"<text>"')

export const withoutUserContentIn = (client: CrashClient): CrashClient => ({
  captureException: (crash, details) => {
    if (crash instanceof Error)
      crash.message = withoutUserContent(crash.message)
    client.captureException(crash, {
      ...details,
      fingerprint:
        details?.fingerprint && withoutUserContent(details.fingerprint),
    })
  },
})
