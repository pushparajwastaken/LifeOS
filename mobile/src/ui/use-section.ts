// What every screen needs: open the phone's data, show it, follow its changes, save through the website's actions, sync.
import type { SupabaseClient } from '@supabase/supabase-js'
import { addNetworkStateListener } from 'expo-network'
import { useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { resolveNotice } from '@/features/quests/quest-notices'
import { runAction, type ActionFields } from '../platform/run-action'
import { createClient } from '../platform/supabase-server'
import { openSession } from '../session'
import { refreshOutside, refreshOutsideSoon } from '../widgets/refresh'
import { toSignIn } from './to-sign-in'

export type Session = NonNullable<Awaited<ReturnType<typeof openSession>>>
export type Message = { text: string; tone: 'info' | 'error' }
type Action = (form: FormData) => Promise<unknown>
type Loader<T> = (client: SupabaseClient, userId: string) => Promise<T>

const siteNotice = (code: string): Message | null => resolveNotice(code) ?? null

/** `load` and `noticeFor` must keep their identity between renders: define them outside the component or use useCallback. */
export function useSection<T>(load: Loader<T>, noticeFor: (code: string) => Message | null = siteNotice) {
  const router = useRouter()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [data, setData] = useState<T | null>(null)
  const [counts, setCounts] = useState({ unsent: 0, replaced: 0 })
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Message | null>(null)
  const working = useRef(false)

  useEffect(() => {
    openSession().then((open) => {
      setSession(open)
      if (!open) toSignIn(router)
    }, (error: unknown) => {
      console.error('The phone\'s data could not be opened.', error)
      setNotice({ text: 'Your data on this phone could not be opened. Close LifeOS and open it again.', tone: 'error' })
    })
  }, [router])

  const sync = useCallback(async () => {
    const result = await session?.sync().catch((error: unknown) => {
      console.error('Syncing failed.', error)
      return { state: 'offline' as const }
    })
    if (result) setOffline(result.state === 'offline')
  }, [session])

  // The screen follows the phone's data, whoever changed it: this screen, a widget or a sync.
  useEffect(() => {
    if (!session) return
    let latest = 0
    let open = true
    const show = () => {
      const turn = (latest += 1)
      setCounts({ unsent: session.store.edits.length, replaced: session.store.kept.length })
      createClient().then((client) => load(client, session.user.id)).then((next) => { if (open && turn === latest) setData(next) }, (error: unknown) => {
        console.error('A screen could not be read.', error)
        if (open) setNotice({ text: 'This page could not be read from your phone.', tone: 'error' })
      })
    }
    show()
    void sync()
    const stopData = session.store.onChange(() => { show(); refreshOutsideSoon() })
    // Shown again on return, because the day may have changed.
    const stopApp = AppState.addEventListener('change', (state) => { if (state === 'active') { show(); void sync() } })
    const stopNetwork = addNetworkStateListener(({ isInternetReachable }) => { if (isInternetReachable) void sync() })
    return () => { open = false; stopData(); stopApp.remove(); stopNetwork.remove() }
  }, [session, sync, load])

  /** Runs one of the website's actions. Answers with the page the website would open next, or null when nothing was saved. */
  const run = useCallback(async (action: Action, fields: ActionFields): Promise<string | null> => {
    if (working.current) return null
    working.current = true
    setBusy(true)
    let path: string | null = null
    try {
      const result = await runAction(action, fields)
      const shown = result.notice ? noticeFor(result.notice) : null
      if (shown?.tone !== 'error') path = result.path
      setNotice(shown)
    } catch (error) {
      console.error('An action failed.', error)
      setNotice({ text: 'That could not be saved on this phone. Nothing was changed.', tone: 'error' })
    }
    working.current = false
    setBusy(false)
    // Straight away, because the person may be leaving for the home screen.
    void refreshOutside()
    void sync()
    return path
  }, [noticeFor, sync])

  return { session, data, ...counts, offline, busy, notice, run, sync }
}
