import { useHeaderHeight } from 'expo-router/react-navigation'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView } from 'react-native'

/** Makes a page end above the keyboard, so the field being typed in stays visible. It starts below the title bar, which counts too. */
export function KeyboardRoom({ children }: { children: ReactNode }) {
  return <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={useHeaderHeight()} style={{ flex: 1 }}>{children}</KeyboardAvoidingView>
}
