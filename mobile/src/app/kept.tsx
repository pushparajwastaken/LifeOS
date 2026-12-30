import { Redirect, Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, ScrollView, Text, View } from 'react-native'
import { describeKept, forgetKept, restoreKept, type KeptVersion } from '../offline/restore'
import { createClient } from '../platform/supabase-server'
import { openSession } from '../session'
import { Button, Notice } from '../ui/controls'
import { usePalette } from '../ui/theme'
import { refreshOutside } from '../widgets/refresh'

type Session = NonNullable<Awaited<ReturnType<typeof openSession>>>

export default function ReplacedChanges() {
  const colors = usePalette()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [versions, setVersions] = useState<KeptVersion[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'error' } | null>(null)

  useEffect(() => { openSession().then(setSession, () => setNotice({ text: 'Your data on this phone could not be opened.', tone: 'error' })) }, [])
  useEffect(() => {
    if (!session) return
    const show = () => setVersions(session.store.kept.map((item) => describeKept(session.store, item)).reverse())
    show()
    return session.store.onChange(show)
  }, [session])

  async function run(work: (open: Session) => Promise<boolean>, done: string) {
    if (busy || !session) return
    setBusy(true)
    try {
      setNotice(await work(session) ? { text: done, tone: 'info' } : { text: 'This version no longer fits your data, so it was not restored. It is still listed here.', tone: 'error' })
    } catch (error) {
      console.error('A kept version could not be changed.', error)
      setNotice({ text: 'That could not be saved on this phone. Nothing was changed.', tone: 'error' })
    }
    setBusy(false)
    void refreshOutside()
    void session.sync().catch((error: unknown) => console.error('Syncing failed.', error))
  }

  function askToDelete({ id, title }: KeptVersion) {
    Alert.alert('Delete this version?', `${title}. This only deletes the copy kept on this phone. It cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void run(async ({ store }) => { await forgetKept(store, id); return true }, 'Deleted.') },
    ])
  }

  if (session === null) return <Redirect href="/sign-in" />
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 24 }}>
      <Stack.Screen options={{ title: 'Replaced changes' }} />
      <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 22 }}>When the same thing is changed in two places, LifeOS uses the newer change. The other one is kept here, on this phone only.</Text>
      {notice ? <Notice {...notice} /> : null}
      {session && versions.length === 0 ? <Text style={{ color: colors.text, fontSize: 16 }}>Nothing has been replaced.</Text> : null}
      {versions.map((version) => (
        <View key={version.id} style={{ gap: 10, borderTopWidth: 2, borderColor: colors.rule, paddingTop: 16 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{version.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 15 }}>{new Date(version.at).toLocaleString()}</Text>
          <Text style={{ color: colors.text, fontSize: 16 }}>{version.reason}</Text>
          {version.fields.map(({ name, value }) => (
            <Text key={name} style={{ color: colors.text, fontSize: 16 }}><Text style={{ fontWeight: '700' }}>{name}: </Text>{value}</Text>
          ))}
          {version.canRestore ? <Button label="Restore this version" disabled={busy} onPress={() => void run(async ({ store }) => restoreKept(store, await createClient(), version.id), 'Restored.')} /> : null}
          <Button plain label={version.canRestore ? 'Delete this version' : 'Remove from this list'} disabled={busy} onPress={() => askToDelete(version)} />
        </View>
      ))}
    </ScrollView>
  )
}
