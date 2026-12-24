import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest, NextResponse } from 'next/server.js'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { GET: openLink } = await load('app/auth/callback/route.ts')
const { updatePasswordAction } = await load('app/auth/actions.ts')
const { RECOVERY_COOKIE } = await load('lib/supabase/recovery.ts')

const UNREACHABLE = [
  { name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' },
  { name: 'AuthRetryableFetchError', status: 503, message: 'unavailable' },
  { name: 'AuthApiError', status: 429, code: 'over_request_rate_limit', message: 'slow down' },
]

/** The response to a valid recovery link from the email, which marks the browser as recovering. */
async function openRecoveryLink() {
  const client = fakeSupabase()
  client.auth.exchangeCodeForSession = async () => ({ error: null })
  globalThis.__fakeSupabase = client
  const response = await openLink(new NextRequest('https://lifeos.test/auth/callback?flow=recovery&next=/update-password&code=1'))
  assert.equal(response.headers.get('location'), 'https://lifeos.test/update-password')
  assert.equal(response.cookies.get(RECOVERY_COOKIE)?.value, 'verified')
  return response
}

/** Submits the form; `userError` and `updateError` are the sign-in service's answers. */
async function submit({ userError = null, updateError = null } = {}) {
  // The browser's cookies. As in a real one, clearing a cookie only works on the path it was set for.
  const browser = new Map()
  const receive = (cookies) => { for (const { name, value, path } of cookies.getAll()) if (value) browser.set(`${name} ${path}`, value); else browser.delete(`${name} ${path}`) }
  receive((await openRecoveryLink()).cookies)
  globalThis.__fakeCookies = {
    get: (name) => (browser.has(`${name} /update-password`) ? { value: browser.get(`${name} /update-password`) } : undefined),
    delete: (...args) => { const { cookies } = new NextResponse(); cookies.delete(...args); receive(cookies) },
  }
  const client = fakeSupabase({}, { user: userError ? null : { id: 'user-1' }, authError: userError })
  const calls = []
  client.auth.updateUser = async () => { calls.push('update'); return { error: updateError } }
  client.auth.signOut = async () => { calls.push('sign out'); return { error: null } }
  let state
  const redirectedTo = await runAction(async (form) => { state = await updatePasswordAction({}, form) }, client, { password: 'new password', confirmPassword: 'new password' })
  return { error: state?.error, redirectedTo, calls, linkKept: [...browser.keys()].some((key) => key.startsWith(RECOVERY_COOKIE)) }
}

test('a new password is saved and ends the recovery', async () => {
  assert.deepEqual(await submit(), { error: undefined, redirectedTo: '/update-password?updated=1', calls: ['update', 'sign out'], linkKept: false })
})

test('an unreachable sign-in service is not an expired link: nothing changes and the user can try again', async () => {
  for (const userError of UNREACHABLE) {
    const { error, calls, linkKept } = await submit({ userError })
    assert.match(error, /not changed.*try again/i)
    assert.doesNotMatch(error, /link/i)
    assert.deepEqual(calls, [])
    assert.equal(linkKept, true)
  }
})

test('losing the answer to the change asks to try again, without a new link', async () => {
  for (const updateError of UNREACHABLE) {
    const { error, calls, linkKept } = await submit({ updateError })
    assert.match(error, /could not confirm.*try again/i)
    assert.doesNotMatch(error, /link/i)
    assert.deepEqual(calls, ['update'])
    assert.equal(linkKept, true)
  }
})

test('a retry after a change that did go through says the password is already set', async () => {
  const { error } = await submit({ updateError: { name: 'AuthApiError', status: 422, code: 'same_password', message: 'same' } })
  assert.match(error, /already your password/i)
})

test('a refused session still ends the recovery', async () => {
  const { error, calls, linkKept } = await submit({ userError: { name: 'AuthApiError', status: 403, code: 'bad_jwt', message: 'invalid' } })
  assert.match(error, /invalid or expired/)
  assert.deepEqual(calls, [])
  assert.equal(linkKept, false)
})
