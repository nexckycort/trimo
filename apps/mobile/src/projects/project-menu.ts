import { ActionSheetIOS, Alert, Platform } from 'react-native'
import { strings } from '@/i18n/strings'

export const showProjectMenu = (
  name: string,
  onRename: () => void,
  onDelete: () => void
) => {
  if (Platform.OS === 'ios')
    return ActionSheetIOS.showActionSheetWithOptions(
      {
        title: name,
        options: [
          strings.projects.rename,
          strings.common.delete,
          strings.common.cancel,
        ],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (index) => [onRename, onDelete][index]?.()
    )
  Alert.alert(
    name,
    undefined,
    [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.common.delete, style: 'destructive', onPress: onDelete },
      { text: strings.projects.rename, onPress: onRename },
    ],
    { cancelable: true }
  )
}

export const confirmDelete = (onConfirm: () => void) =>
  Alert.alert(strings.projects.deleteTitle, strings.projects.deleteMessage, [
    { text: strings.common.cancel, style: 'cancel' },
    { text: strings.common.delete, style: 'destructive', onPress: onConfirm },
  ])

export const promptRename = (name: string, onRename: (name: string) => void) =>
  Alert.prompt(
    strings.projects.renameTitle,
    undefined,
    [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.common.save,
        isPreferred: true,
        onPress: (value) => {
          const trimmed = value?.trim()
          if (trimmed) onRename(trimmed)
        },
      },
    ],
    'plain-text',
    name
  )
