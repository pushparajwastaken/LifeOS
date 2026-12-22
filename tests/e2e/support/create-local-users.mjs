// Creates two throwaway users in the LOCAL Supabase stack and writes their sign-in details to .local/test.env,
// which git ignores and the test:e2e and test:integration scripts load.
// Usage: npx supabase@3.1.0 status -o env | node tests/e2e/support/create-local-users.mjs
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { PRODUCTION_PROJECT_REF } from './staging.ts'

let input = ''
for await (const chunk of process.stdin) input += chunk
const status = Object.fromEntries([...input.matchAll(/^([A-Z_]+)="?([^"\r\n]*)"?\s*$/gm)].map(([, key, value]) => [key, value]))
const url = status.API_URL
const key = status.ANON_KEY || status.PUBLISHABLE_KEY
if (!url || !key) throw new Error('No API address or public key in the Supabase status. Is the local database running?')
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Refusing to create test users on a project that is not local.')

async function signUp(label) {
  const email = `qa-e2e-${label}-${randomBytes(4).toString('hex')}@lifeos-local.test`
  const password = randomBytes(18).toString('base64url')
  const response = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, data: { display_name: `QA ${label.toUpperCase()}` } }),
  })
  const body = await response.json()
  if (!response.ok || !body.access_token) throw new Error(`Sign-up failed for user ${label}: ${response.status} ${body.error_code ?? body.msg ?? ''}`)
  return { email, password }
}

const [a, b] = await Promise.all([signUp('a'), signUp('b')])
mkdirSync('.local', { recursive: true })
writeFileSync('.local/test.env', [
  `LIFEOS_TEST_SUPABASE_URL=${url}`,
  `LIFEOS_TEST_SUPABASE_ANON_KEY=${key}`,
  `LIFEOS_PRODUCTION_PROJECT_REF=${PRODUCTION_PROJECT_REF}`,
  `LIFEOS_TEST_USER_A_EMAIL=${a.email}`,
  `LIFEOS_TEST_USER_A_PASSWORD=${a.password}`,
  `LIFEOS_TEST_USER_B_EMAIL=${b.email}`,
  `LIFEOS_TEST_USER_B_PASSWORD=${b.password}`,
  '',
].join('\n'))
console.log('Created two local test users and wrote .local/test.env')
