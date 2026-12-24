import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.invalid'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
const { updateSession } = await load('lib/supabase/proxy.ts')

/** Sends a request through the real Supabase client; only the network is replaced. */
async function visit(t, path, answer, method = 'GET') {
  t.mock.method(console, 'error', () => {})
  t.mock.method(globalThis, 'fetch', answer)
  const jwt = [{ alg: 'HS256', typ: 'JWT' }, { sub: 'user-1', exp: 9999999999 }, 'signature'].map((part) => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.')
  const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 9999999999, user: { id: 'user-1' } }
  const cookie = answer ? `sb-supabase-auth-token=base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}` : ''
  return updateSession(new NextRequest(`https://lifeos.test${path}`, { method, headers: { cookie } }))
}
const json = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const passed = (response) => response.headers.get('x-middleware-next') === '1'

test('a confirmed user passes', async (t) => {
  assert.ok(passed(await visit(t, '/tasks', json(200, { id: 'user-1' }))))
})

test('a refused session goes to login and remembers the page', async (t) => {
  const response = await visit(t, '/tasks?view=done', json(403, { code: 'bad_jwt', message: 'invalid' }))
  assert.equal(response.headers.get('location'), 'https://lifeos.test/login?next=%2Ftasks%3Fview%3Ddone')
})

test('an unreachable sign-in service answers 503: not let in, not sent to login, session kept', async (t) => {
  for (const answer of [async () => { throw new TypeError('fetch failed') }, json(500, {}), json(503, {})]) {
    for (const method of ['GET', 'POST']) {
      const response = await visit(t, '/tasks', answer, method)
      assert.equal(response.status, 503)
      assert.ok(!passed(response))
      assert.equal(response.headers.get('location'), null)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.equal(response.headers.get('set-cookie'), null)
    }
    t.mock.restoreAll()
  }
})

test('the proxy skips the web app manifest (browsers fetch it without cookies) but not look-alike paths', async () => {
  const { config } = await load('proxy.ts')
  const covered = (path) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path))
  assert.equal(covered('/manifest.webmanifest'), false)
  for (const path of ['/', '/tasks', '/settings/export', '/manifest.webmanifest/tasks', '/manifestXwebmanifest', '/tasks/manifest.webmanifest']) assert.equal(covered(path), true, path)
})

test('signing in returns to the wanted page, never to another site', async () => {
  const { signInAction } = await load('app/auth/actions.ts')
  const signIn = (next) => {
    const client = fakeSupabase()
    client.auth.signInWithPassword = async () => ({ error: null })
    return runAction((form) => signInAction({}, form), client, { email: 'a@example.test', password: 'secret', ...(next && { next }) })
  }
  assert.equal(await signIn('/tasks?view=done'), '/tasks?view=done')
  assert.equal(await signIn(), '/')
  assert.equal(await signIn('https://evil.example/tasks'), '/')
  assert.equal(await signIn('//evil.example'), '/')
})
