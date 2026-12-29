// Public names against a real database, saved directly through the API as a signed-in user could: a copy of someone's
// name that only looks the same is refused. A public profile cannot be deleted, so each test user keeps one, not shared.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'

const env = process.env
const { LIFEOS_TEST_SUPABASE_URL: url, LIFEOS_TEST_SUPABASE_ANON_KEY: key, LIFEOS_PRODUCTION_PROJECT_REF: production } = env
const configured = Boolean(url && key && production && env.LIFEOS_TEST_USER_A_EMAIL && env.LIFEOS_TEST_USER_B_EMAIL)
if (configured && url.includes(production)) throw new Error('Refusing to run against the production project')
const options = { skip: configured ? false : 'staging test environment variables are not set' }

async function signIn(user) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.auth.signInWithPassword({ email: env[`LIFEOS_TEST_USER_${user}_EMAIL`], password: env[`LIFEOS_TEST_USER_${user}_PASSWORD`] })
  assert.equal(error, null, error?.message)
  const profiles = () => db.from('public_profiles')
  return {
    /** Creates the row with this name, or renames the one an earlier run left. */
    save: async (name) => {
      const { error } = await profiles().insert({ user_id: data.user.id, public_name: name })
      if (!error?.message.includes('public_profiles_pkey')) return error?.code ?? null
      return (await profiles().update({ public_name: name }).eq('user_id', data.user.id)).error?.code ?? null
    },
    rename: async (name) => (await profiles().update({ public_name: name }).eq('user_id', data.user.id)).error?.code ?? null,
  }
}

test('a name that only looks like another one is taken', options, async () => {
  const [a, b] = await Promise.all([signIn('A'), signIn('B')])
  const name = `QA Name ${Date.now()}`
  assert.equal(await a.save(name), null)
  assert.equal(await b.save(`${name} B`), null)

  const copies = {
    'soft hyphen': name.replace('QA', 'Q\u00ADA'), 'Arabic letter mark': `${name}\u061C`, joiner: name.replace('Name', 'Na\u200Dme'),
    'variation selector': `${name}\uFE0F`, 'no-break space': name.replace(' ', '\u00A0'), 'blank filler': name.replace(' ', '\u3164'),
    'wide letter': name.replace('Q', '\uFF31'), 'other case': name.toLowerCase(),
  }
  for (const [kind, copy] of Object.entries(copies)) assert.equal(await b.rename(copy), '23505', kind)

  assert.equal(await b.rename('\u00AD\u00AD\u00AD'), '23514', 'nothing that can be seen')
  for (const fine of [`आशा क्\u200Dष ${Date.now()}`, `👩\u200D💻 Dev ${Date.now()}`]) assert.equal(await b.rename(fine), null, fine)
})
