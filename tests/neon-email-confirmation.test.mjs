import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'

Object.assign(process.env, {
  LIFEOS_BACKEND: 'neon',
  NEON_AUTH_BASE_URL: 'https://neon.invalid/auth',
  NEON_DATA_API_URL: 'https://neon.invalid/rest',
  NEON_AUTH_COOKIE_SECRET: 'x'.repeat(32),
  NEXT_PUBLIC_SITE_URL: 'https://lifeos.test',
})
const { confirmEmailAction, resendEmailCodeAction, signInAction, signUpAction } = await load('app/auth/actions.ts')
const { createNeonClient } = await load('lib/neon/client.ts')

const EMAIL = 'a@example.test'
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const USER_TOKEN = ['header', Buffer.from(JSON.stringify({ sub: 'user-1', role: 'authenticated', email: EMAIL, name: 'Ada' })).toString('base64url'), 'signature'].join('.')

/** Runs an action with Neon answering from `answers` by path; a path that is not listed has no session. */
async function run(t, action, fields, answers = {}) {
  const sent = []
  const cookies = []
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url).pathname.replace(/^\/(auth|rest)\//, '')
    sent.push([path, init.body ? JSON.parse(init.body) : null])
    return answers[path]?.() ?? json(401, {})
  })
  globalThis.__fakeCookies = {
    getAll: () => [],
    get: () => undefined,
    set: (name, value, options) => cookies.push({ name, value, ...options }),
    delete: ({ name, path }) => cookies.push({ name, value: '', path }),
  }
  let state
  const redirectedTo = await runAction(async (form) => { state = await action({}, form) }, createNeonClient(), fields)
  t.mock.restoreAll()
  return { state, redirectedTo, sent, cookie: cookies.find(({ name }) => name === 'lifeos_confirm_email') }
}

const confirm = (t, answer, fields = {}) => run(t, confirmEmailAction, { email: EMAIL, code: '123456', ...fields }, { 'email-otp/verify-email': answer })
const REMEMBERED = { name: 'lifeos_confirm_email', value: EMAIL, httpOnly: true, secure: false, sameSite: 'lax', path: '/sign-up-success', maxAge: 3600 }

test('signing up without a session asks for the code and remembers the address outside the URL', async (t) => {
  const { redirectedTo, cookie } = await run(t, signUpAction, { email: EMAIL, password: 'long enough' }, { 'sign-up/email': () => json(200, { token: null, user: { id: 'user-1' } }) })
  assert.equal(redirectedTo, '/sign-up-success')
  assert.deepEqual(cookie, REMEMBERED)
})

test('signing in with an unconfirmed address asks for the code; a wrong password does not', async (t) => {
  const unconfirmed = await run(t, signInAction, { email: EMAIL, password: 'long enough' }, { 'sign-in/email': () => json(403, { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' }) })
  assert.equal(unconfirmed.redirectedTo, '/sign-up-success')
  assert.deepEqual(unconfirmed.cookie, REMEMBERED)
  const wrong = await run(t, signInAction, { email: EMAIL, password: 'long enough' }, { 'sign-in/email': () => json(401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }) })
  assert.match(wrong.state.error, /invalid email or password/i)
  assert.equal(wrong.redirectedTo, null)
  assert.equal(wrong.cookie, undefined)
})

test('a right code confirms the address, then asks to sign in when Neon starts no session', async (t) => {
  const { redirectedTo, sent, cookie } = await confirm(t, () => json(200, { status: true, token: null }), { code: ' 123 456 ' })
  assert.equal(redirectedTo, '/sign-up-success?confirmed=1')
  assert.deepEqual(sent[0], ['email-otp/verify-email', { email: EMAIL, otp: '123456' }])
  assert.deepEqual(cookie, { name: 'lifeos_confirm_email', value: '', path: '/sign-up-success' })
})

test('a right code that also signs in creates the profile and opens the app', async (t) => {
  const { redirectedTo, sent } = await run(t, confirmEmailAction, { email: EMAIL, code: '123456' }, {
    'email-otp/verify-email': () => json(200, { status: true, token: 'session' }),
    token: () => json(200, { token: USER_TOKEN }),
    profiles: () => new Response(null, { status: 201 }),
  })
  assert.equal(redirectedTo, '/')
  assert.deepEqual(sent.at(-1), ['profiles', { id: 'user-1', display_name: 'Ada' }])
})

test('a wrong, expired or used-up code keeps the user on the page', async (t) => {
  for (const [status, code] of [[400, 'INVALID_OTP'], [400, 'OTP_EXPIRED'], [403, 'TOO_MANY_ATTEMPTS']]) {
    const { state, redirectedTo, cookie } = await confirm(t, () => json(status, { code, message: code }))
    assert.match(state.error, /wrong or has expired/)
    assert.equal(redirectedTo, null)
    assert.equal(cookie, undefined)
  }
})

test('no answer from Neon is not a wrong code', async (t) => {
  for (const answer of [() => { throw new TypeError('fetch failed') }, () => json(503, {}), () => json(429, {})]) {
    const { state } = await confirm(t, answer)
    assert.match(state.error, /could not check.*try again/i)
  }
})

test('something that cannot be a code is not sent', async (t) => {
  for (const code of ['', 'abcdef', '12', '1'.repeat(11)]) {
    const { state, sent } = await confirm(t, () => json(200, {}), { code })
    assert.match(state.error, /only has digits/)
    assert.deepEqual(sent, [])
  }
})

test('a new code can be sent, and a failure says so', async (t) => {
  const path = 'email-otp/send-verification-otp'
  const ok = await run(t, resendEmailCodeAction, { email: EMAIL }, { [path]: () => json(200, { success: true }) })
  assert.deepEqual(ok.state, { sent: true })
  assert.deepEqual(ok.sent, [[path, { email: EMAIL, type: 'email-verification' }]])
  const failed = await run(t, resendEmailCodeAction, { email: EMAIL }, { [path]: () => json(429, {}) })
  assert.match(failed.state.error, /could not send/i)
})
