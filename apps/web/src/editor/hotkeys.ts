import type {
  FormatDisplayOptions,
  UseHotkeyCommonOptions,
} from '@tanstack/react-hotkeys'

const OPEN_LAYER =
  'dialog[open], :is([role=dialog], [role=alertdialog], [role=menu]):not([data-state=closed])'

export const noOpenLayer = () => document.querySelector(OPEN_LAYER) === null

export const EDITOR_HOTKEYS: UseHotkeyCommonOptions = {
  enabled: noOpenLayer,
  ignoreInputs: true,
  ignoreDefaultPrevented: true,
}

export const HOTKEY_LABEL = {
  useSymbols: { modifiers: true, keys: false },
} satisfies FormatDisplayOptions
