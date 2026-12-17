import { HotkeysProvider, useHotkeys } from '@tanstack/react-hotkeys'
import { editorStore } from '../editor-store'
import { EDITOR_HOTKEYS, noOpenLayer } from '../hotkeys'
import { isPreviewFullscreen } from '../preview/fullscreen'
import { pressTool } from './press-tool'
import { toolsIn } from './registry'
import { shortcutsOf, toolForShortcut } from './shortcuts'
import { toolStateOf } from './tool-store'
import type { ToolScope } from './types'

export function ToolHotkeys({ scope }: { scope: ToolScope }) {
  return (
    <HotkeysProvider scope='tools'>
      <ScopeHotkeys scope={scope} />
    </HotkeysProvider>
  )
}

function ScopeHotkeys({ scope }: { scope: ToolScope }) {
  const tools = toolsIn(scope)
  useHotkeys(
    shortcutsOf(tools).map((hotkey) => {
      const boundTool = () =>
        toolForShortcut(tools, hotkey, toolStateOf(editorStore.state))
      return {
        hotkey,
        callback: (event) => {
          const tool = event.repeat ? undefined : boundTool()
          if (tool) pressTool(tool)
        },
        options: {
          enabled: () =>
            noOpenLayer() &&
            !isPreviewFullscreen() &&
            boundTool() !== undefined,
        },
      }
    }),
    EDITOR_HOTKEYS
  )
  return null
}
