import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, View } from 'react-native'
import { MOBILE_MORE_GROUPS } from '@/components/layout/nav-links'
import { READY } from '../data/ready'
import { signOut } from '../session'
import { Button, Heading, LinkRow } from '../ui/controls'
import { Page, changes } from '../ui/page'
import { toSignIn } from '../ui/to-sign-in'
import { useSection } from '../ui/use-section'
import { turnOffReminders } from '../platform/reminders'
import { refreshOutside } from '../widgets/refresh'

const nothing = async () => ({})

export default function More() {
  const router = useRouter()
  const section = useSection(nothing)
  const { session, busy, unsent } = section
  const [leaving, setLeaving] = useState(false)
  const groups = MOBILE_MORE_GROUPS.map((group) => ({ ...group, links: group.links.filter(({ href }) => READY.includes(href)) })).filter(({ links }) => links.length)

  async function leave() {
    setLeaving(true)
    try {
      await signOut()
      await turnOffReminders()
      await refreshOutside()
      toSignIn(router)
    } catch (error) {
      console.error('Signing out failed.', error)
      setLeaving(false)
      Alert.alert('Not fully signed out', 'Some of your data could not be removed from this phone. Try again.')
    }
  }

  function askToSignOut() {
    if (unsent === 0) return void leave()
    Alert.alert('Sign out and lose changes?', `${changes(unsent)} on this phone ${unsent === 1 ? 'has' : 'have'} not been sent yet. Signing out deletes ${unsent === 1 ? 'it' : 'them'}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void leave() },
    ])
  }

  return (
    <Page title="More" section={section}>
      <View>
        <LinkRow title="Search" onPress={() => router.push('/search')} />
        <LinkRow title="Quick add" onPress={() => router.push('/add')} />
      </View>
      {groups.map(({ id, label, links }) => (
        <View key={id}>
          <Heading>{label}</Heading>
          {links.map((link) => <LinkRow key={link.href} title={link.label} onPress={() => router.push(link.href as '/more')} />)}
        </View>
      ))}
      <Button plain label="Sign out" disabled={busy || leaving || !session} onPress={askToSignOut} />
    </Page>
  )
}
