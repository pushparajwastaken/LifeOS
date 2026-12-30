import { useLastNotificationResponse } from 'expo-notifications'
import { Stack, usePathname, useRouter } from 'expo-router'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { sharedItem } from '../data/incoming'
import { setReminders } from '../platform/reminders'
import { auth, openSession } from '../session'
import { usePalette } from '../ui/theme'
import { toSignIn } from '../ui/to-sign-in'
import { refreshOutside } from '../widgets/refresh'

export default function Layout() {
  const colors = usePalette()
  const router = useRouter()
  const pathname = usePathname()
  const response = useLastNotificationResponse()

  useEffect(() => auth.onSessionEnded(() => {
    toSignIn(router)
    void refreshOutside()
    setReminders([]).catch((error: unknown) => console.warn('The reminders were not cleared.', error))
  }), [router])

  // A tapped reminder opens what it is about.
  const page = response?.notification.request.content.data?.page
  const tapped = response?.notification.request.identifier
  useEffect(() => { if (typeof page === 'string' && page.startsWith('/')) router.push(page as '/more') }, [page, tapped, router])

  // Something shared into LifeOS waits until someone is signed in, so signing in first does not lose it.
  useEffect(() => {
    const open = async () => {
      if (getSharedPayloads().length === 0 || !(await openSession())) return
      const [shared] = getSharedPayloads()
      clearSharedPayloads()
      const item = shared ? sharedItem(shared.value) : null
      if (item) router.push({ pathname: '/add', params: item })
    }
    const check = () => void open().catch((error: unknown) => console.error('A shared item could not be opened.', error))
    check()
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') check() })
    return () => listener.remove()
  }, [pathname, router])

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text, contentStyle: { backgroundColor: colors.background } }} />
    </>
  )
}
