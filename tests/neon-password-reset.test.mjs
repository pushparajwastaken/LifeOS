import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest, NextResponse } from 'next/server.js'
import { load, runAction } from './helpers/app-modules.mjs'

Object.assign(process.env, {
  LIFEOS_BACKEND: 'neon',
  NEON_AUTH_BASE_URL: 'https://neon.invalid/auth',
  NEON_DATA_API_URL: 'https://neon.invalid/rest',
  NEON_AUTH_COOKIE_SECRET: 'x'.repeat(32),
  NEXT_PUBLIC_SITE_URL: 'https://lifeos.test',
})
const { GET: openLink } = await load('app/auth/callback/route.ts')
const { requestPasswordResetAction, updatePasswordAction } = await load('app/auth/actions.ts')
const { createNeonClient } = await load('lib/neon/client.ts')
const { RECOVERY_COOKIE } = await load('lib/supabase/recovery.ts')

const LINK = 'https://lifeos.test/auth/callback?flow=recovery&next=%2Fupdate-password'
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Replaces the network with `answer(path, body)` and records what was sent. */
function network(t, answer) {
  const sent = []
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url).pathname.replace('/auth/', '')
    const body = init.body ? JSON.parse(init.body) : null
    sent.push([path, body])
    return answer(path, body)
  })
  return sent
}

/** Opens the link from the email, then submits the form with the cookies it left in the browser. */
async function reset(password = 'new password', link = `${LINK}&token=one-time`) {
  const browser = new Map()
  const receive = (cookies) => { for (const { name, value, path } of cookies.getAll()) if (value) browser.set(`${name} ${path}`, value); else browser.delete(`${name} ${path}`) }
  receive((await openLink(new NextRequest(link))).cookies)
  const key = `${RECOVERY_COOKIE} /update-password`
  globalThis.__fakeCookies = {
    getAll: () => [],
    get: (name) => (name === RECOVERY_COOKIE && browser.has(key) ? { value: browser.get(key) } : undefined),
    set: () => {},
    delete: (...args) => { const { cookies } = new NextResponse(); cookies.delete(...args); receive(cookies) },
  }
  let state
  const redirectedTo = await runAction(async (form) => { state = await updatePasswordAction({}, form) }, null, { password, confirmPassword: password })
  return { error: state?.error, redirectedTo, linkKept: browser.has(key) }
}

test('asking for a link sends the page to come back to', async (t) => {
  const sent = network(t, () => json(200, { status: true }))
  globalThis.__fakeCookies = { getAll: () => [], set: () => {} }
  let state
  await runAction(async (form) => { state = await requestPasswordResetAction({}, form) }, createNeonClient(), { email: 'A@example.test' })
  assert.deepEqual(state, { sent: true })
  assert.deepEqual(sent, [['request-password-reset', { email: 'a@example.test', redirectTo: LINK }]])
})

test('the link hides its token in a cookie that scripts cannot read', async () => {
  const response = await openLink(new NextRequest(`${LINK}&token=one-time`))
  assert.equal(response.headers.get('location'), 'https://lifeos.test/update-password')
  const { value, httpOnly, sameSite, path, maxAge } = response.cookies.get(RECOVERY_COOKIE)
  assert.deepEqual({ value, httpOnly, sameSite, path, maxAge }, { value: 'one-time', httpOnly: true, sameSite: 'lax', path: '/update-password', maxAge: 900 })
})

test('a refused link, or a token outside the reset flow, does not start a reset', async () => {
  const refused = await openLink(new NextRequest(`${LINK}&error=INVALID_TOKEN`))
  assert.equal(refused.headers.get('location'), 'https://lifeos.test/update-password?error=invalid-link')
  const elsewhere = await openLink(new NextRequest('https://lifeos.test/auth/callback?token=one-time'))
  assert.equal(elsewhere.headers.get('location'), 'https://lifeos.test/auth/error')
  for (const response of [refused, elsewhere]) assert.equal(response.cookies.get(RECOVERY_COOKIE), undefined)
})

test('a new password is saved with the token, then this browser is signed out', async (t) => {
  const sent = network(t, () => json(200, { status: true }))
  assert.deepEqual(await reset(), { error: undefined, redirectedTo: '/update-password?updated=1', linkKept: false })
  assert.deepEqual(sent, [['reset-password', { newPassword: 'new password', token: 'one-time' }], ['sign-out', {}]])
})

test('a used or expired token ends the reset', async (t) => {
  network(t, () => json(400, { code: 'INVALID_TOKEN', message: 'Invalid token' }))
  const { error, linkKept } = await reset()
  assert.match(error, /invalid or expired/)
  assert.equal(linkKept, false)
})

test('no answer keeps the link and does not claim the password is unchanged', async (t) => {
  for (const answer of [() => { throw new TypeError('fetch failed') }, () => json(503, {}), () => json(429, {})]) {
    network(t, answer)
    const { error, linkKept, redirectedTo } = await reset()
    assert.match(error, /could not confirm.*signing in with the new password/i)
    assert.equal(linkKept, true)
    assert.equal(redirectedTo, null)
    t.mock.restoreAll()
  }
})

test('without a link, or with a password Neon would refuse, nothing is sent', async (t) => {
  const sent = network(t, () => json(200, { status: true }))
  assert.match((await reset('new password', `${LINK}&error=INVALID_TOKEN`)).error, /invalid or expired/)
  assert.match((await reset('x'.repeat(129))).error, /shorter/)
  assert.deepEqual(sent, [])
})
