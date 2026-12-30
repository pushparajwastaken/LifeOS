import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'

const { createNeonAuth } = await load('src/auth/neon-auth.ts')

const BASE = 'https://auth.test/neondb/auth'
const COOKIE = '__Secure-neon-auth.session_token=abc.def%3D'
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const jwt = (seconds, claims = {}) => `${encode({ alg: 'EdDSA' })}.${encode({ sub: 'user-1', role: 'authenticated', email: 'a@example.com', name: 'Zoë', exp: seconds, ...claims })}.sig`

function setup(answers, { saved = null, now = 1_000_000 } = {}) {
  const calls = []
  const state = { saved, now }
  const auth = createNeonAuth({
    baseUrl: BASE,
    origin: 'https://lifeos.test',
    now: () => state.now,
    store: { read: async () => state.saved, write: async (value) => { state.saved = value }, clear: async () => { state.saved = null } },
    fetch: async (url, init) => {
      calls.push({ path: url.slice(BASE.length), init })
      const answer = answers[url.slice(BASE.length)]
      const result = typeof answer === 'function' ? await answer() : answer
      if (result instanceof Error) throw result
      return result.clone()
    },
  })
  return { auth, calls, state }
}
const signedIn = () => Response.json({ user: { id: 'user-1' } }, { headers: { 'set-cookie': `${COOKIE}; Path=/; HttpOnly; Secure; SameSite=None` } })
const token = (seconds, claims) => Response.json({ token: jwt(seconds, claims) })

test('signing in keeps only the session cookie and sends the site as origin', async () => {
  const { auth, calls, state } = setup({ '/sign-in/email': signedIn(), '/token': token(2000) })
  assert.deepEqual(await auth.signIn('a@example.com', 'pw'), { error: null })
  assert.equal(state.saved, COOKIE)
  assert.equal(calls[0].init.headers.Origin, 'https://lifeos.test')
  assert.equal(calls[0].init.credentials, 'omit')
  const user = await auth.getUser()
  assert.deepEqual(user, { user: { id: 'user-1', email: 'a@example.com', user_metadata: { display_name: 'Zoë' } }, error: null })
  assert.equal(calls[1].init.headers.Cookie, COOKIE)
})

test('a refused sign-in saves nothing and reports the code', async () => {
  const { auth, state } = setup({ '/sign-in/email': Response.json({ code: 'INVALID_EMAIL_OR_PASSWORD' }, { status: 401 }) })
  const { error } = await auth.signIn('a@example.com', 'no')
  assert.equal(error.code, 'INVALID_EMAIL_OR_PASSWORD')
  assert.equal(error.status, 401)
  assert.equal(state.saved, null)
})

test('sign-up, codes and resets save no session, and a refusal keeps its code', async () => {
  const { auth, calls, state } = setup({
    '/sign-up/email': signedIn(), '/email-otp/verify-email': Response.json({ code: 'INVALID_OTP' }, { status: 400 }),
    '/email-otp/send-verification-otp': Response.json({}, { status: 429 }), '/request-password-reset': new Error('offline'),
  })
  assert.deepEqual(await auth.signUp('a@example.com', 'long enough', 'Zoë'), { error: null })
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: 'a@example.com', password: 'long enough', name: 'Zoë' })
  assert.equal((await auth.confirmEmail('a@example.com', '123456')).error.code, 'INVALID_OTP')
  assert.equal((await auth.sendCode('a@example.com')).error.status, 429)
  assert.equal((await auth.sendResetLink('a@example.com')).error.code, 'unavailable')
  assert.equal(JSON.parse(calls[3].init.body).redirectTo, 'https://lifeos.test/auth/callback?flow=recovery&next=%2Fupdate-password')
  assert.equal(state.saved, null)
})

test('the sign-in form checks each step and never says that an address has an account', async () => {
  const { problemWith, messageFor } = await load('src/auth/sign-in-rules.ts')
  const good = { email: ' A@Example.com ', password: 'long enough', code: '123 456' }
  for (const mode of ['in', 'up', 'code', 'reset']) assert.equal(problemWith(mode, good), null, mode)
  assert.match(problemWith('up', { ...good, password: 'short' }), /at least 8/)
  assert.equal(problemWith('in', { ...good, password: 'short' }), null)
  assert.match(problemWith('code', { ...good, code: 'abc' }), /only has digits/)
  assert.match(problemWith('reset', { ...good, email: 'nobody' }), /valid email/)
  assert.equal(messageFor('up', { code: 'USER_ALREADY_EXISTS', message: '', status: 422 }), messageFor('up', { code: 'other', message: '', status: 422 }))
  assert.match(messageFor('up', { code: 'PASSWORD_COMPROMISED', message: '', status: 400 }), /stronger/)
})

test('a success without a session cookie is an error, not a sign-in', async () => {
  const { auth, state } = setup({ '/sign-in/email': Response.json({ user: { id: 'user-1' } }) })
  assert.equal((await auth.signIn('a@example.com', 'pw')).error.code, 'no_session_cookie')
  assert.equal(state.saved, null)
})

test('simultaneous requests share one token, which is renewed a minute before it ends', async () => {
  const { auth, calls, state } = setup({ '/token': () => token(state.now / 1000 + 900) }, { saved: COOKIE })
  await Promise.all([auth.getToken(), auth.getToken(), auth.getToken()])
  assert.equal(calls.length, 1)
  state.now += 830_000
  await auth.getToken()
  assert.equal(calls.length, 1)
  state.now += 20_000
  await auth.getToken()
  assert.equal(calls.length, 2)
})

test('no connection or a server error keeps the session', async () => {
  for (const answer of [new TypeError('Network request failed'), new Response('', { status: 503 }), new Response('', { status: 429 })]) {
    const { auth, state } = setup({ '/token': answer }, { saved: COOKIE })
    const { token: value, error } = await auth.getToken()
    assert.equal(value, null)
    assert.equal(error.code, 'unavailable')
    assert.equal(state.saved, COOKIE)
  }
})

test('a session ended elsewhere is forgotten and announced once', async () => {
  const { auth, state } = setup({ '/token': new Response('', { status: 401 }) }, { saved: COOKIE })
  let ended = 0
  auth.onSessionEnded(() => { ended += 1 })
  assert.equal((await auth.getToken()).error.code, 'no_session')
  assert.equal((await auth.getToken()).error.code, 'no_session')
  assert.equal(state.saved, null)
  assert.equal(ended, 1)
})

test('signing out offline still forgets the session on the phone', async () => {
  const { auth, state } = setup({ '/token': token(2000), '/sign-out': new TypeError('Network request failed') }, { saved: COOKIE })
  await auth.getToken()
  await auth.signOut()
  assert.equal(state.saved, null)
  assert.equal((await auth.getToken()).error.code, 'no_session')
})

test('a token that arrives after signing out is not used', async () => {
  let release
  const { auth, state } = setup({ '/token': () => new Promise((resolve) => { release = () => resolve(token(2000)) }), '/sign-out': new Response('{}') }, { saved: COOKIE })
  const pending = auth.getToken()
  await new Promise((resolve) => setImmediate(resolve))
  await auth.signOut()
  release()
  assert.equal((await pending).token, null)
  assert.equal(state.saved, null)
})

test('a token for another role is refused', async () => {
  const { auth } = setup({ '/token': token(2000, { role: 'anonymous' }) }, { saved: COOKIE })
  assert.equal((await auth.getToken()).token, null)
})
