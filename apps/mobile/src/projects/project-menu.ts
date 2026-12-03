import { ActionSheetIOS, Alert, Platform } from 'react-native'

export const showProjectMenu = (
  name: string,
  onRename: () => void,
  onDelete: () => void
) => {
  if (Platform.OS === 'ios')
    return ActionSheetIOS.showActionSheetWithOptions(
      {
        title: name,
        options: ['Rename', 'Delete', 'Cancel'],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (index) => [onRename, onDelete][index]?.()
    )
  Alert.alert(
    name,
    undefined,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
      { text: 'Rename', onPress: onRename },
    ],
    { cancelable: true }
  )
}

export const confirmDelete = (onConfirm: () => void) =>
  Alert.alert(
    'Delete project?',
    'Its imported videos will be removed from Trimo. Originals in your gallery are kept.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onConfirm },
    ]
  )

export const promptRename = (name: string, onRename: (name: string) => void) =>
  Alert.prompt(
    'Rename project',
    undefined,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Save',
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
