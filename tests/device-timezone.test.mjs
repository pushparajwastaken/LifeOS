import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { deviceTimeZone } = await load('features/settings/settings-domain.ts')
const { saveDeviceTimeZoneAction } = await load('features/settings/device-timezone-actions.ts')
const { createZoneSettler, readAfterSettling } = await load('features/settings/components/device-timezone-store.ts')

const USER = 'user-1'
const CREATED = '2026-12-01T08:00:00.123456+00:00'
const EDITED = '2026-12-02T09:30:00.654321+00:00'
const profile = (extra = {}) => ({ id: USER, display_name: 'Your space', timezone: 'UTC', created_at: CREATED, updated_at: CREATED, ...extra })

const send = (client, zone) => {
  globalThis.__fakeSupabase = client
  return saveDeviceTimeZoneAction(zone)
}
const zoneOf = (client, id = USER) => client.tables.profiles.find((row) => row.id === id).timezone
const writes = (client) => client.calls.filter((call) => call.operation !== 'select')

test('a zone from the device is stored under its current name', () => {
  assert.equal(deviceTimeZone('Asia/Kolkata'), 'Asia/Kolkata')
  assert.equal(deviceTimeZone('Asia/Calcutta'), 'Asia/Kolkata')
})

test('UTC, unknown names and anything that is not text give nothing to save', () => {
  for (const value of ['UTC', 'Etc/UTC', '', 'Mars/Base', null, undefined, 5, {}]) assert.equal(deviceTimeZone(value), null, String(value))
})

test('a new profile gets the zone of the device, and nobody else’s changes', async () => {
  const client = fakeSupabase({ profiles: [profile({ id: 'user-2' }), profile()] })
  assert.equal(await send(client, 'Asia/Calcutta'), 'saved')
  assert.equal(zoneOf(client), 'Asia/Kolkata')
  assert.equal(zoneOf(client, 'user-2'), 'UTC')
})

test('UTC stays when the person has saved their profile', async () => {
  const client = fakeSupabase({ profiles: [profile({ updated_at: EDITED })] })
  assert.equal(await send(client, 'Asia/Kolkata'), 'kept')
  assert.equal(zoneOf(client), 'UTC')
})

test('a zone that is already set stays', async () => {
  const client = fakeSupabase({ profiles: [profile({ timezone: 'Europe/Paris' })] })
  assert.equal(await send(client, 'Asia/Kolkata'), 'kept')
  assert.equal(zoneOf(client), 'Europe/Paris')
})

test('an unknown zone never reaches the database', async () => {
  const client = fakeSupabase({ profiles: [profile()] })
  for (const value of ['Mars/Base', 'UTC', null]) assert.equal(await send(client, value), 'kept')
  assert.deepEqual(client.calls, [])
})

test('a failed read or a missing profile saves nothing and can be tried again', async () => {
  const broken = fakeSupabase({ profiles: [profile()] })
  broken.fail({ table: 'profiles', operation: 'select' })
  assert.equal(await send(broken, 'Asia/Kolkata'), 'failed')
  assert.deepEqual(writes(broken), [])

  const missing = fakeSupabase({ profiles: [] })
  assert.equal(await send(missing, 'Asia/Kolkata'), 'failed')
  assert.deepEqual(writes(missing), [])
})

test('a failed save is reported as failed', async () => {
  const client = fakeSupabase({ profiles: [profile()] })
  client.fail({ table: 'profiles', operation: 'update' })
  assert.equal(await send(client, 'Asia/Kolkata'), 'failed')
  assert.equal(zoneOf(client), 'UTC')
})

for (const [what, change] of [
  ['another zone', { timezone: 'Europe/Paris', updated_at: EDITED }],
  ['UTC on purpose', { updated_at: EDITED }],
]) {
  test(`choosing ${what} in Settings at the same moment wins`, async () => {
    const client = fakeSupabase({ profiles: [profile()] })
    // Runs just before the update, after the profile has been read.
    client.fail((call) => {
      if (call.operation === 'update') Object.assign(client.tables.profiles[0], change)
      return false
    })
    assert.equal(await send(client, 'Asia/Kolkata'), 'kept')
    assert.equal(zoneOf(client), change.timezone ?? 'UTC')
  })
}

/** A sender that records what it was given and answers with `answers` in turn, then with 'kept'. */
function recorder(...answers) {
  const sent = []
  const sender = async (zone) => {
    sent.push(zone)
    const answer = answers.shift() ?? 'kept'
    if (answer instanceof Error) throw answer
    return answer
  }
  return { sent, sender }
}
const inKolkata = () => 'Asia/Kolkata'

test('the zone is sent once per user, however many ask', async () => {
  const { sent, sender } = recorder()
  const settle = createZoneSettler(sender, inKolkata)
  await Promise.all([settle('a@lifeos.test'), settle('a@lifeos.test')])
  await settle('a@lifeos.test')
  assert.deepEqual(sent, ['Asia/Kolkata'])
  await settle('b@lifeos.test')
  assert.equal(sent.length, 2)
})

test('a device on UTC, or one that reports nothing, sends nothing', async () => {
  const { sent, sender } = recorder()
  await createZoneSettler(sender, () => 'UTC')('a@lifeos.test')
  await createZoneSettler(sender, () => undefined)('a@lifeos.test')
  assert.deepEqual(sent, [])
})

test('a failed or lost answer never throws, and the next page tries again', async () => {
  const { sent, sender } = recorder('failed', new Error('offline'), 'saved')
  const settle = createZoneSettler(sender, inKolkata)
  for (let page = 0; page < 5; page += 1) await settle('a@lifeos.test')
  assert.equal(sent.length, 3)
})

test('no answer at all stops holding things up after the wait', async () => {
  let sent = 0
  const settle = createZoneSettler(() => { sent += 1; return new Promise(() => {}) }, inKolkata, 10)
  await settle('a@lifeos.test')
  await settle('a@lifeos.test')
  assert.equal(sent, 2)
})

test('a late failure for one user does not make the next user send twice', async () => {
  let failFirst
  const sent = []
  const settle = createZoneSettler((zone) => {
    sent.push(zone)
    return sent.length === 1 ? new Promise((resolve) => { failFirst = () => resolve('failed') }) : Promise.resolve('kept')
  }, inKolkata)
  const first = settle('a@lifeos.test')
  await settle('b@lifeos.test')
  failFirst()
  await first
  await settle('b@lifeos.test')
  assert.equal(sent.length, 2)
})

test('quick add reads the zone only after the device’s zone is settled', async () => {
  const order = []
  let finish
  const settle = () => new Promise((resolve) => { finish = () => { order.push('settled'); resolve() } })
  const reading = readAfterSettling('a@lifeos.test', async () => { order.push('read'); return 'Asia/Kolkata' }, settle)
  await new Promise((resolve) => setTimeout(resolve, 5))
  assert.deepEqual(order, [])
  finish()
  assert.equal(await reading, 'Asia/Kolkata')
  assert.deepEqual(order, ['settled', 'read'])
})

test('quick add still reads the zone when the user is not known yet', async () => {
  assert.equal(await readAfterSettling(null, async () => 'Europe/Paris', () => assert.fail('nobody to settle for')), 'Europe/Paris')
})

test('nothing is read or saved while signed out', async () => {
  const client = fakeSupabase({ profiles: [profile()] }, { user: null })
  assert.equal(await send(client, 'Asia/Kolkata'), 'failed')
  assert.deepEqual(client.calls, [])
})
