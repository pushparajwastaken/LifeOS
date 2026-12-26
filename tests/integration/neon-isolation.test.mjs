// Neon trial: two throwaway users against the project in NEON_AUTH_BASE_URL and NEON_DATA_API_URL.
//   node --env-file=.local/neon.env --test tests/integration/neon-isolation.test.mjs
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test, { before } from 'node:test'

const { NEON_AUTH_BASE_URL: authUrl, NEON_DATA_API_URL: apiUrl, NEXT_PUBLIC_SITE_URL: origin = 'http://localhost:3000' } = process.env
const skip = authUrl && apiUrl ? false : 'NEON_AUTH_BASE_URL and NEON_DATA_API_URL are not set'

async function signUp(label) {
  const response = await fetch(`${authUrl}/sign-up/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ email: `neon-trial-${label}-${randomUUID()}@example.com`, password: randomUUID(), name: `Trial ${label}` }),
  })
  assert.ok(response.ok, `sign-up answered ${response.status}: ${await response.clone().text()}`)
  const cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ')
  const { token } = await (await fetch(`${authUrl}/token`, { headers: { cookie, Origin: origin } })).json()
  assert.ok(token, 'no token: is email verification switched on?')
  return { token, id: JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).sub }
}

async function api(user, method, path, body) {
  const headers = { 'Content-Type': 'application/json', Prefer: 'return=representation' }
  if (user) headers.Authorization = `Bearer ${user.token}`
  const response = await fetch(`${apiUrl}/${path}`, { method, headers, body: body && JSON.stringify(body) })
  return { status: response.status, body: await response.json().catch(() => null) }
}

let owner, other, task
before(async () => {
  if (skip) return
  owner = await signUp('owner')
  other = await signUp('other')
  const created = await api(owner, 'POST', 'tasks', { user_id: owner.id, title: 'Private task' })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  task = created.body[0]
})

test('the owner reads their task', { skip }, async () => {
  assert.deepEqual((await api(owner, 'GET', 'tasks?select=id')).body, [{ id: task.id }])
})

test('another user cannot read, change or delete it, or add one in the owner’s name', { skip }, async () => {
  const path = `tasks?id=eq.${task.id}`
  assert.deepEqual((await api(other, 'GET', path)).body, [])
  assert.deepEqual((await api(other, 'PATCH', path, { title: 'Changed' })).body, [])
  assert.deepEqual((await api(other, 'DELETE', path)).body, [])
  const forged = await api(other, 'POST', 'tasks', { user_id: owner.id, title: 'Forged' })
  assert.equal(forged.body.code, '42501')
  assert.deepEqual((await api(owner, 'GET', 'tasks?select=id,title')).body, [{ id: task.id, title: 'Private task' }])
})

test('without a valid token nothing is readable', { skip }, async () => {
  assert.ok((await api(null, 'GET', 'tasks')).status >= 400)
  const [header, claims] = owner.token.split('.')
  assert.equal((await api({ token: `${header}.${claims}.${Buffer.alloc(64).toString('base64url')}` }, 'GET', 'tasks')).status, 401)
})
