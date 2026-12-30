import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert } from 'react-native'
import { turnOffReminders } from '../platform/reminders'
import { deleteAccount } from '../session'
import { refreshOutside } from '../widgets/refresh'
import { Body, Button, Field, Heading, Notice } from './controls'
import { toSignIn } from './to-sign-in'

/** The last part of Settings. The account goes on the server first, then everything LifeOS kept on this phone. */
export function DeleteAccount() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function remove() {
    setDeleting(true)
    setProblem(null)
    try {
      const result = await deleteAccount(password)
      if (!result.deleted) return setProblem(result.message)
      await turnOffReminders()
      await refreshOutside()
      toSignIn(router)
      Alert.alert('Your account is deleted', result.calendarLeft
        ? 'Every record is gone. Google did not confirm that LifeOS lost its access to your calendar, so remove LifeOS from the connected apps in your Google account.'
        : 'Your sign-in and every record you had in LifeOS have been removed.')
    } catch (error) {
      console.error('Deleting the account did not finish.', error)
      setProblem('Something went wrong before this finished. Choose Sign out in More to remove your data from this phone, then check on the website whether you can still sign in.')
    } finally {
      setDeleting(false)
    }
  }

  const ask = () => Alert.alert('Delete your account?', 'Your sign-in and every record you have in LifeOS are deleted straight away. This cannot be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete everything', style: 'destructive', onPress: () => void remove() },
  ])

  return (
    <>
      <Heading>Delete account</Heading>
      <Body muted>This deletes your sign-in and every record you have in LifeOS, here and on the website. Nobody can bring them back, so export your data first if you want to keep a copy.</Body>
      {problem ? <Notice tone="error" text={problem} /> : null}
      <Field label="Your password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" maxLength={128} />
      <Button plain label={deleting ? 'Deleting…' : 'Delete account'} disabled={deleting || !password} onPress={ask} />
    </>
  )
}
