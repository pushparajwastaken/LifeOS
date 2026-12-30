import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, ScrollView } from 'react-native'
import type { AuthError } from '../auth/neon-auth'
import { cleanCode, cleanEmail, messageFor, problemWith, type SignInMode } from '../auth/sign-in-rules'
import { auth, signIn } from '../session'
import { Body, Button, Field, Notice } from '../ui/controls'
import { KeyboardRoom } from '../ui/keyboard-room'
import { refreshOutside } from '../widgets/refresh'

const TITLES: Record<SignInMode, string> = { in: 'Sign in to LifeOS', up: 'Create your account', code: 'Confirm your email', reset: 'Reset your password' }
const SUBMIT: Record<SignInMode, [string, string]> = {
  in: ['Sign in', 'Signing in…'], up: ['Create account', 'Creating your account…'], code: ['Confirm email', 'Confirming…'], reset: ['Send reset link', 'Sending…'],
}

export default function SignIn() {
  const router = useRouter()
  const [mode, setMode] = useState<SignInMode>('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'error' } | null>(null)
  const address = cleanEmail(email)
  const fail = (text: string) => setNotice({ text, tone: 'error' })
  const go = (next: SignInMode) => { setMode(next); setNotice(null); setCode('') }

  function askToDiscard(count: number) {
    Alert.alert(
      'Another account has unsent changes',
      `${count === 1 ? '1 change' : `${count} changes`} made on this phone by another account were not sent yet. Signing in deletes them. To keep them, sign in with that account first.`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete them and sign in', style: 'destructive', onPress: () => void work(() => enter(true)) }],
    )
  }

  /** Signing in is the last step of every way in, so a new account and a confirmed one end here too. */
  async function enter(discard = false) {
    const result = await signIn(address, password, { discard })
    if (result.state === 'unsent') return askToDiscard(result.count)
    if (result.state === 'failed') {
      if (result.error.code !== 'EMAIL_NOT_VERIFIED') return fail(messageFor('in', result.error))
      setMode('code')
      return setNotice({ text: `Enter the code we sent to ${address}.`, tone: 'info' })
    }
    setPassword('')
    router.replace('/')
    void refreshOutside()
  }

  async function work(task: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setNotice(null)
    try {
      await task()
    } catch (error) {
      console.error('Signing in failed.', error)
      fail('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function submit() {
    const problem = problemWith(mode, { email, password, code })
    if (problem) return fail(problem)
    void work(async () => {
      if (mode === 'in') return enter()
      const steps: Record<Exclude<SignInMode, 'in'>, () => Promise<{ error: AuthError | null }>> = {
        up: () => auth.signUp(address, password, name.trim().slice(0, 120) || 'Your space'),
        code: () => auth.confirmEmail(address, cleanCode(code)),
        reset: () => auth.sendResetLink(address),
      }
      const { error } = await steps[mode]()
      if (error) return fail(messageFor(mode, error))
      // That step is done and can't be repeated, so a lost connection from here leaves the sign-in form.
      go('in')
      if (mode !== 'reset') return enter()
      setNotice({ text: 'If that address has an account, a reset link is on its way. Choose your new password on the page it opens, then sign in here.', tone: 'info' })
    })
  }

  const resend = () => void work(async () => {
    const { error } = await auth.sendCode(address)
    if (error) return fail(error.status === 429 ? messageFor('in', error) : 'We could not send a code right now. Wait a moment, then try again.')
    setNotice({ text: 'If this address still needs confirming, a new code is on its way.', tone: 'info' })
  })

  return (
    <KeyboardRoom>
      <Stack.Screen options={{ title: TITLES[mode], headerBackVisible: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        {mode === 'up' ? <Field label="Name (optional)" value={name} onChangeText={setName} autoComplete="name" maxLength={120} /> : null}
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={254} />
        {mode === 'in' || mode === 'up' ? (
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onSubmitEditing={submit} />
        ) : null}
        {mode === 'up' ? <Body muted>At least 8 characters.</Body> : null}
        {mode === 'code' ? (
          <>
            <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={16} onSubmitEditing={submit} />
            <Body muted>It works for 5 minutes. Check your spam folder if you can’t find the email.</Body>
          </>
        ) : null}
        {notice ? <Notice {...notice} /> : null}
        <Button label={SUBMIT[mode][busy ? 1 : 0]} disabled={busy} onPress={submit} />
        {mode === 'code' ? <Button plain label="Send a new code" disabled={busy} onPress={resend} /> : null}
        {mode === 'in' ? (
          <>
            <Button plain label="Create an account" disabled={busy} onPress={() => go('up')} />
            <Button plain label="Forgot password?" disabled={busy} onPress={() => go('reset')} />
          </>
        ) : <Button plain label="Back to sign in" disabled={busy} onPress={() => go('in')} />}
      </ScrollView>
    </KeyboardRoom>
  )
}
