import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { DEFAULT_LAYOUT, readPreferences } = await load('features/settings/preferences-domain.ts')
const { changePreferences } = await load('features/settings/preferences-service.ts')
const { setLayoutAction } = await load('features/settings/settings-actions.ts')
const { readProfile } = await load('lib/profile.ts')

const USER = 'user-1'
const DEFAULTS = { layout: DEFAULT_LAYOUT, dismissed: [], welcomed: false }
const profiles = (preferences) => ({ profiles: [{ id: USER, preferences, updated_at: 'first' }, { id: 'user-2', preferences: {}, updated_at: 'first' }] })
const stored = (client, id = USER) => client.tables.profiles.find((row) => row.id === id).preferences

/** Runs `change` on the stored row just before each of the first `times` updates, as another tab would. */
function interfere(client, times, change) {
  client.fail((call) => {
    if (call.table === 'profiles' && call.operation === 'update' && times > 0) {
      times -= 1
      const row = client.tables.profiles[0]
      row.preferences = change(row.preferences)
      row.updated_at = `other-${times}`
    }
    return false
  })
}

test('someone who never chose gets the simpler layout, and a saved classic layout stays', () => {
  assert.equal(DEFAULT_LAYOUT, 'students')
  assert.equal(readPreferences({ layout: 'classic' }).layout, 'classic')
})

test('anything unreadable becomes the default', () => {
  for (const value of [undefined, null, 'text', 5, [], {}, { layout: 'other', dismissed: 'x', welcomed: 'yes' }]) {
    assert.deepEqual(readPreferences(value), DEFAULTS, JSON.stringify(value))
  }
})

test('one bad value does not lose the good ones', () => {
  assert.deepEqual(readPreferences({ layout: 'students', dismissed: ['habit', 7], welcomed: 1 }), { layout: 'students', dismissed: ['habit'], welcomed: false })
})

test('a change keeps the other keys, known or not, and nobody else’s row changes', async () => {
  const client = fakeSupabase(profiles({ dismissed: ['habit'], future: { a: 1 } }))
  assert.equal(await changePreferences(client, USER, { layout: 'students' }), true)
  assert.deepEqual(stored(client), { dismissed: ['habit'], future: { a: 1 }, layout: 'students' })
  assert.deepEqual(stored(client, 'user-2'), {})
})

test('two changes at once are both kept', async () => {
  const client = fakeSupabase(profiles({}))
  interfere(client, 1, (current) => ({ ...current, welcomed: true }))
  assert.equal(await changePreferences(client, USER, { layout: 'students' }), true)
  assert.deepEqual(stored(client), { welcomed: true, layout: 'students' })
})

test('after a second collision, or a failure, it says that nothing was saved', async () => {
  const busy = fakeSupabase(profiles({}))
  interfere(busy, 2, (current) => ({ ...current, welcomed: true }))
  assert.equal(await changePreferences(busy, USER, { layout: 'students' }), false)
  assert.deepEqual(stored(busy), { welcomed: true })

  for (const operation of ['select', 'update']) {
    const broken = fakeSupabase(profiles({ welcomed: true }))
    broken.fail({ table: 'profiles', operation })
    assert.equal(await changePreferences(broken, USER, { layout: 'students' }), false)
    assert.deepEqual(stored(broken), { welcomed: true })
  }
  assert.equal(await changePreferences(fakeSupabase({ profiles: [] }), USER, { layout: 'students' }), false)
})

test('Settings turns the simpler layout on and off', async () => {
  const client = fakeSupabase(profiles({}))
  assert.match(await runAction(setLayoutAction, client, { layout: 'students' }), /notice=layout-on/)
  assert.equal((await readProfile(client, USER)).preferences.layout, 'students')
  assert.match(await runAction(setLayoutAction, client, { layout: 'classic' }), /notice=layout-off/)
  assert.equal((await readProfile(client, USER)).preferences.layout, 'classic')
  assert.match(await runAction(setLayoutAction, client, { layout: 'other' }), /notice=save-failed/)
  client.fail({ table: 'profiles', operation: 'update' })
  assert.match(await runAction(setLayoutAction, client, { layout: 'students' }), /notice=save-failed/)
})

test('every page with the shell says which layout to use', () => {
  const app = new URL('../app/', import.meta.url)
  const pages = readdirSync(app, { recursive: true }).filter((file) => /(^|[\\/])page\.tsx$/.test(file))
    .map((file) => [file, readFileSync(new URL(file.replaceAll('\\', '/'), app), 'utf8')])
    .filter(([, source]) => source.includes('<AppShell'))
  assert.ok(pages.length > 30)
  for (const [file, source] of pages) {
    for (const [tag] of source.matchAll(/<AppShell[^>]*>/g)) assert.match(tag, / layout=\{/, file)
  }
})
