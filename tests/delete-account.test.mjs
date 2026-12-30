import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'

Object.assign(process.env, { LIFEOS_BACKEND: 'neon', NEON_AUTH_BASE_URL: 'https://neon.invalid/auth', NEON_DATA_API_URL: 'https://neon.invalid/rest', NEON_AUTH_COOKIE_SECRET: 'x'.repeat(32) })
const { deleteAccountAction } = await load('features/settings/account-actions.ts')
const { DELETE: releaseCalendar } = await load('app/auth/calendar-access/route.ts')
const { resolveNotice } = await load('features/quests/quest-notices.ts')

const FORM = { password: 'pw', confirm: 'delete' }
const SETTINGS = (notice) => `/settings?notice=${notice}`

/** A signed-in client that records the steps of a deletion. */
function client({ signIn = null, rpc = { data: true, error: null } } = {}) {
  const steps = []
  return {
    steps,
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-1', email: 'a@example.com' } }, error: null }),
      signInWithPassword: async ({ email, password }) => { steps.push(`sign in ${email} ${password}`); return { error: signIn } },
      signOut: async () => { steps.push('sign out'); return { error: null } },
    },
    from: (table) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { steps.push(table); return { data: null, error: null } } }) }) }),
    rpc: async (name) => { steps.push(name); return rpc },
  }
}

test('deleting checks the password, deletes the account and ends on the public page', async () => {
  const supabase = client()
  assert.equal(await runAction(deleteAccountAction, supabase, FORM), '/delete-account?done=1')
  assert.deepEqual(supabase.steps, ['sign in a@example.com pw', 'habit_calendar_connections', 'lifeos_delete_own_account', 'sign out'])
})

test('nothing is deleted without the tick, the right password, or an answer from the sign-in service', async () => {
  const cases = [
    [{ password: 'pw' }, {}, 'delete-confirm'],
    [{ confirm: 'delete' }, {}, 'account-password'],
    [FORM, { signIn: { name: 'AuthApiError', status: 400 } }, 'account-password'],
    [FORM, { signIn: { name: 'AuthRetryableFetchError', status: 0 } }, 'account-unavailable'],
  ]
  for (const [form, options, notice] of cases) {
    const supabase = client(options)
    assert.equal(await runAction(deleteAccountAction, supabase, form), SETTINGS(notice))
    assert.equal(supabase.steps.includes('lifeos_delete_own_account'), false, notice)
    assert.equal(resolveNotice(notice).tone, 'error')
  }
})

test('a refused deletion says the records are still there and keeps the session', async (t) => {
  t.mock.method(console, 'error', () => {})
  for (const rpc of [{ data: null, error: { code: 'PGRST202' } }, { data: false, error: null }]) {
    const supabase = client({ rpc })
    assert.equal(await runAction(deleteAccountAction, supabase, FORM), SETTINGS('account-delete-failed'))
    assert.equal(supabase.steps.includes('sign out'), false)
  }
})

test('the app can only release its own calendar access, with a token the database accepts', async (t) => {
  const ask = (authorization) => releaseCalendar(new Request('https://lifeos.test/auth/calendar-access', { method: 'DELETE', headers: authorization ? { authorization } : {} }))
  let answer
  const network = t.mock.method(globalThis, 'fetch', async () => answer())
  assert.equal((await ask()).status, 401)
  assert.equal((await ask('Bearer nonsense')).status, 401)
  assert.equal(network.mock.callCount(), 0)

  answer = () => Response.json({ message: 'bad token' }, { status: 401 })
  assert.equal((await ask('Bearer a.b.c')).status, 401)
  answer = () => Response.json([])
  assert.equal((await ask('Bearer a.b.c')).status, 204)
  assert.equal(new Headers(network.mock.calls.at(-1).arguments[1].headers).get('authorization'), 'Bearer a.b.c')
})
