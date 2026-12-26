import type { Asset } from '@trimo/core'
import type { ReactNode } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { pickAudio, pickVideoSound } from '@/lib/media-import'

export function SoundMenu({
  onPick,
  children,
}: {
  onPick: (asset: Asset) => void
  children: ReactNode
}) {
  const { pause } = useTool()

  const pickFile = async () => {
    await pause()
    const asset = await pickAudio()
    if (asset) onPick(asset)
  }

  const pickVideo = async () => {
    await pause()
    const asset = await pickVideoSound()
    if (asset === 'silent') {
      toast(strings.audio.videoHasNoSound)
      return
    }
    if (asset) onPick(asset)
  }

  return (
    <DropdownMenu>
      {children}
      <DropdownMenuContent align='end'>
        <DropdownMenuItem onSelect={pickFile}>
          <DropdownMenuItemIcon name={FILE_ICON} />
          <DropdownMenuItemText>
            {strings.templates.fromFile}
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={pickVideo}>
          <DropdownMenuItemIcon name={VIDEO_ICON} />
          <DropdownMenuItemText>
            {strings.templates.fromVideo}
          </DropdownMenuItemText>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const FILE_ICON = {
  ios: 'music.note',
  android: 'music_note',
  web: 'music_note',
} as const
const VIDEO_ICON = { ios: 'film', android: 'movie', web: 'movie' } as const
