import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PUBLIC_NAME_LIMITS, sharingInputSchema } from '../features/settings/settings-domain.ts'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { updateSharingAction } = await load('features/settings/settings-actions.ts')
const { getSharingProfile } = await load('features/settings/settings-service.ts')

const migration = readFileSync(new URL('../supabase/migrations/20261229110000_sharing_and_rankings.sql', import.meta.url), 'utf8')
const nameRules = migration.slice(migration.indexOf('create table public.public_profiles'), migration.indexOf('create unique index public_profiles_name_key'))
const accepts = (publicName) => sharingInputSchema.safeParse({ publicName, onLeaderboard: false, showSubject: false }).success
const cleaned = (publicName) => sharingInputSchema.parse({ publicName, onLeaderboard: false, showSubject: false }).publicName

const USER = 'user-1'
const own = (extra = {}) => ({ user_id: USER, profile_id: 'p1', public_name: 'Asha', on_leaderboard: false, show_subject: false, ...extra })
const other = { user_id: 'user-2', profile_id: 'p2', public_name: 'Ben', on_leaderboard: true, show_subject: true }
const writes = (client) => client.calls.filter(({ operation }) => operation !== 'select')

/** Makes the next write of `operation` fail as the database would. */
function refuse(client, operation, error) {
  const from = client.from
  let done = false
  client.from = (table) => {
    const query = from(table)
    const run = query.run.bind(query)
    query.run = () => {
      if (done || query.operation !== operation) return run()
      done = true
      return { data: null, error }
    }
    return query
  }
}
const duplicate = (constraint) => ({ code: '23505', message: `duplicate key value violates unique constraint "${constraint}"` })

test('name limits match the database', () => {
  const [, min, max] = /char_length\(public_name\) between (\d+) and (\d+)/.exec(nameRules)
  assert.deepEqual(PUBLIC_NAME_LIMITS, { min: Number(min), max: Number(max) })
  assert.equal(accepts('A'), false)
  assert.equal(accepts('Al'), true)
  assert.equal(accepts('x'.repeat(40)), true)
  assert.equal(accepts('x'.repeat(41)), false)
  // The database counts characters, not UTF-16 units.
  assert.equal(accepts('😀'), false)
  assert.equal(accepts('😀'.repeat(40)), true)
})

test('every character the database refuses is refused here', () => {
  const refused = /public_name !~ '\[\[:cntrl:\]([^\]]*)\]'/.exec(nameRules)[1]
  const code = (escape) => Number.parseInt(escape.slice(2), 16)
  const points = [...refused.matchAll(/(\\u[0-9A-F]{4})(?:-(\\u[0-9A-F]{4}))?/g)].flatMap(([, from, to]) => {
    const start = code(from)
    return Array.from({ length: (to ? code(to) : start) - start + 1 }, (_, index) => start + index)
  })
  assert.ok(points.includes(0x202e) && points.includes(0x200b) && points.length > 20)
  const control = [...Array(0x20).keys(), ...Array.from({ length: 0x21 }, (_, index) => 0x7f + index)]
  for (const point of [...points, ...control]) assert.equal(accepts(`Al${String.fromCodePoint(point)}ex`), false, `U+${point.toString(16)}`)
})

test('a name needs at least one character that can be seen', () => {
  const unseen = /public_name ~ '\[\^\\s([^\]]*)\]'/.exec(nameRules)[1].match(/\\u[0-9A-F]{4}/g).map((escape) => String.fromCodePoint(Number.parseInt(escape.slice(2), 16)))
  assert.ok(unseen.length >= 7)
  for (const character of unseen) assert.equal(accepts(character.repeat(3)), false, character.codePointAt(0).toString(16))
})

test('names in any script are fine, including joiners', () => {
  for (const name of ['José', 'आशा शर्मा', 'क्‍ष नाम', '李小龙', 'محمد', '👩‍💻 Dev', "O'Brien <b>"]) assert.equal(accepts(name), true, name)
})

test('names that look the same are saved the same', () => {
  assert.equal(cleaned('  Asha   Rao '), 'Asha Rao')
  assert.equal(cleaned('Jose\u0301'), 'Jos\u00e9')
})

test('the first save creates the row with the choices, and nothing the database would refuse', async () => {
  const client = fakeSupabase({ public_profiles: [{ ...other }] })
  const url = await runAction(updateSharingAction, client, { publicName: 'Asha', onLeaderboard: 'on' })
  assert.equal(url, '/settings?section=sharing&notice=sharing-saved#sharing')
  assert.deepEqual(writes(client).at(-1).values, { user_id: USER, public_name: 'Asha', on_leaderboard: true, show_subject: false })
  assert.ok(writes(client).every(({ operation }) => operation !== 'upsert'))
})

test('an unticked box turns sharing off, for the signed-in user only', async () => {
  const client = fakeSupabase({ public_profiles: [own({ on_leaderboard: true, show_subject: true }), { ...other }] })
  assert.match(await runAction(updateSharingAction, client, { publicName: 'Asha' }), /notice=sharing-saved/)
  assert.deepEqual(client.tables.public_profiles, [own(), other])
  assert.deepEqual(Object.keys(writes(client)[0].values).sort(), ['on_leaderboard', 'public_name', 'show_subject'])
})

test('a refused name saves nothing', async () => {
  for (const publicName of ['', 'A', 'x'.repeat(41), 'Al\u202Eex']) {
    const client = fakeSupabase({ public_profiles: [own()] })
    assert.equal(await runAction(updateSharingAction, client, { publicName, onLeaderboard: 'on' }), '/settings?section=sharing&notice=public-name-invalid#sharing')
    assert.deepEqual(writes(client), [])
  }
})

test('a taken name is reported when creating and when changing', async () => {
  const creating = fakeSupabase({ public_profiles: [] })
  refuse(creating, 'insert', duplicate('public_profiles_name_key'))
  assert.match(await runAction(updateSharingAction, creating, { publicName: 'Ben' }), /notice=public-name-taken/)
  const changing = fakeSupabase({ public_profiles: [own()] })
  refuse(changing, 'update', duplicate('public_profiles_name_key'))
  assert.match(await runAction(updateSharingAction, changing, { publicName: 'Ben' }), /notice=public-name-taken/)
})

test('two first saves at once do not look like a taken name', async () => {
  const client = fakeSupabase({ public_profiles: [] })
  refuse(client, 'insert', duplicate('public_profiles_pkey'))
  const from = client.from
  client.from = (table) => {
    // The other tab's row appears once this one has tried to insert.
    if (client.insertTried && !client.tables.public_profiles.length) client.tables.public_profiles.push(own())
    const query = from(table)
    const insert = query.insert.bind(query)
    query.insert = (values) => { client.insertTried = true; return insert(values) }
    return query
  }
  assert.match(await runAction(updateSharingAction, client, { publicName: 'Asha', onLeaderboard: 'on' }), /notice=sharing-saved/)
  assert.equal(client.tables.public_profiles[0].on_leaderboard, true)
})

test('a name only the database refuses is reported as invalid, and other failures as not saved', async () => {
  const checked = fakeSupabase({ public_profiles: [own()] })
  refuse(checked, 'update', { code: '23514', message: 'check constraint' })
  assert.match(await runAction(updateSharingAction, checked, { publicName: 'Asha' }), /notice=public-name-invalid/)
  const broken = fakeSupabase({ public_profiles: [own()] })
  broken.fail({ table: 'public_profiles' })
  assert.match(await runAction(updateSharingAction, broken, { publicName: 'Asha' }), /notice=save-failed/)
})

test('the saved choices are read for the signed-in user only', async () => {
  const client = fakeSupabase({ public_profiles: [{ ...other }] })
  assert.equal(await getSharingProfile(client, USER), null)
  client.tables.public_profiles.push(own({ on_leaderboard: true }))
  assert.deepEqual(await getSharingProfile(client, USER), { profileId: 'p1', publicName: 'Asha', onLeaderboard: true, showSubject: false })
})

test('a failed read is an error, so the form never shows sharing as off by mistake', async () => {
  const client = fakeSupabase({ public_profiles: [own({ on_leaderboard: true })] })
  client.fail({ table: 'public_profiles' })
  await assert.rejects(getSharingProfile(client, USER), /sharing/i)
})
