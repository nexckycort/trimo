import type { Device } from '@e2e-dev/mobile'
import { adb, PACKAGE } from './adb.ts'

export const shareIntoApp = (device: Device, file: string) => {
  const kind = file.endsWith('.png') ? 'images' : 'video'
  const id = /_id=(\d+)/.exec(
    adb(
      device,
      'shell',
      `content query --uri content://media/external/${kind}/media --projection _id --where "_display_name='${file}'"`
    )
  )?.[1]
  if (!id) throw new Error(`${file} is not in the media store`)
  const uri = `content://media/external/${kind}/media/${id}`
  adb(
    device,
    'shell',
    `am start -a android.intent.action.SEND -t ${kind === 'images' ? 'image/png' : 'video/mp4'} -d ${uri} --eu android.intent.extra.STREAM ${uri} --grant-read-uri-permission -p ${PACKAGE}`
  )
}
