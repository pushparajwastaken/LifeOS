import { Alert } from 'react-native'

/** Asks before something is deleted for good. */
export function askToDelete(what: string, onDelete: () => void, detail = 'This cannot be undone.') {
  Alert.alert(`Delete ${what}?`, detail, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onDelete }])
}
