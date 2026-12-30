import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'

const { deleteAccount } = await load('src/auth/delete-account.ts')
const USER = { id: 'user-1', email: 'a@example.com', user_metadata: {} }

/** Runs a deletion against made-up answers and returns the result with everything that was asked, in order. */
async function run(t, { signIn = null, signedIn = USER, calendar = null, website = new Response(null, { status: 204 }), rpc = { data: true, error: null, status: 200 } } = {}) {
  t.mock.method(console, 'warn', () => {})
  const steps = []
  const result = await deleteAccount({
    user: USER,
    password: 'pw',
    siteOrigin: 'https://lifeos.test',
    auth: {
      signIn: async (email, password) => { steps.push(`sign in ${email} ${password}`); return { error: signIn } },
      getUser: async () => ({ user: signedIn, error: null }),
      getToken: async () => ({ token: 'token', error: null }),
    },
    remote: {
      from: (table) => ({ select: () => ({ maybeSingle: async () => { steps.push(table); return calendar instanceof Error ? { data: null, error: calendar } : { data: calendar, error: null } } }) }),
      rpc: async (name) => { steps.push(name); return rpc },
    },
    fetch: async (url, { method, headers }) => {
      steps.push(`${method} ${url} ${headers.Authorization}`)
      if (website instanceof Error) throw website
      return website
    },
  })
  return { result, steps }
}
const DELETE = 'lifeos_delete_own_account'
const SIGN_IN = 'sign in a@example.com pw'
const CALENDAR = 'habit_calendar_connections'

test('the password is checked first, then the account is deleted', async (t) => {
  const { result, steps } = await run(t)
  assert.deepEqual(result, { deleted: true, calendarLeft: false })
  assert.deepEqual(steps, [SIGN_IN, CALENDAR, DELETE])
})

test('nothing is deleted with a wrong password, offline, or as someone else', async (t) => {
  const wrong = await run(t, { signIn: { code: 'INVALID_EMAIL_OR_PASSWORD', message: '', status: 401 } })
  assert.match(wrong.result.message, /password is not right/)
  const offline = await run(t, { signIn: { code: 'unavailable', message: '' } })
  assert.match(offline.result.message, /could not be reached/)
  const other = await run(t, { signedIn: { ...USER, id: 'user-2' } })
  const unread = await run(t, { calendar: new Error('down') })
  for (const { result, steps } of [wrong, offline, other, unread]) {
    assert.equal(result.deleted, false)
    assert.equal(steps.includes(DELETE), false)
  }
})

test('Google\'s permission is given back before the account goes, and a failure there is reported', async (t) => {
  const connected = await run(t, { calendar: { user_id: 'user-1' } })
  assert.deepEqual(connected.result, { deleted: true, calendarLeft: false })
  assert.deepEqual(connected.steps, [SIGN_IN, CALENDAR, 'DELETE https://lifeos.test/auth/calendar-access Bearer token', DELETE])
  for (const website of [new Response(null, { status: 502 }), new TypeError('failed')]) {
    assert.deepEqual((await run(t, { calendar: { user_id: 'user-1' }, website })).result, { deleted: true, calendarLeft: true })
  }
})

test('a refused deletion and a lost answer are told apart', async (t) => {
  const refused = await run(t, { rpc: { data: null, error: { code: 'PGRST202' }, status: 404 } })
  assert.match(refused.result.message, /records are still there/)
  const lost = await run(t, { rpc: { data: null, error: { code: '' }, status: 0 } })
  assert.match(lost.result.message, /may already be deleted/)
  assert.equal((await run(t, { rpc: { data: false, error: null, status: 200 } })).result.deleted, false)
})
