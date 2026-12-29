import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getLeaderboard, getPublicProfile } = await load('features/leaderboard/leaderboard-service.ts')

const ID = '11111111-1111-4111-8111-111111111111'
const row = (place, extra = {}) => ({ place, profile_id: `p${place}`, public_name: `Person ${place}`, seconds: 7200 - place, participants: 150, is_me: false, ...extra })
const board = (rows) => {
  const client = fakeSupabase()
  client.functions.lifeos_leaderboard = () => rows
  return client
}

test('the app-wide board is asked for with the chosen period and filter', async () => {
  const client = board([])
  assert.deepEqual(await getLeaderboard(client, 'week', 'study'), { rows: [], me: null, participants: 0 })
  assert.deepEqual(client.calls.map(({ name, values }) => ({ name, values })), [{ name: 'lifeos_leaderboard', values: { p_period: 'week', p_kind: 'study', p_group_id: null } }])
})

test('the own place is found inside and outside the first 100', async () => {
  const inside = await getLeaderboard(board([row(1), row(2, { is_me: true })]), 'day', 'all')
  assert.equal(inside.me.place, 2)
  assert.equal(inside.rows.length, 2)
  assert.equal(inside.participants, 150)
  const outside = await getLeaderboard(board([row(1), row(134, { is_me: true })]), 'day', 'all')
  assert.equal(outside.me.place, 134)
})

test('equal times keep the shared place from the database', async () => {
  const { rows } = await getLeaderboard(board([row(1, { seconds: 600 }), row(1, { seconds: 600, profile_id: 'other' }), row(3, { seconds: 60 })]), 'day', 'all')
  assert.deepEqual(rows.map(({ place }) => place), [1, 1, 3])
})

test('only what the page shows is passed on', async () => {
  const { rows } = await getLeaderboard(board([row(1, { user_id: 'secret', email: 'a@example.com' })]), 'day', 'all')
  assert.deepEqual(Object.keys(rows[0]).sort(), ['isMe', 'name', 'place', 'profileId', 'seconds'])
})

test('a failed read is an error, not an empty board', async () => {
  const client = board([])
  client.fail({ name: 'lifeos_leaderboard' })
  await assert.rejects(getLeaderboard(client, 'day', 'all'), /leaderboard/i)
})

const profileRows = (extra = {}) => ['day', 'week', 'month', 'year'].map((period, index) => ({ public_name: 'Asha', is_me: false, on_leaderboard: true, period, seconds: index * 600, place: index ? 3 : null, participants: index ? 6 : 0, ...extra }))

test('a visible profile has a name and four periods', async () => {
  const client = fakeSupabase()
  client.functions.lifeos_public_profile = ({ p_profile_id }) => (p_profile_id === ID ? profileRows() : [])
  const profile = await getPublicProfile(client, ID)
  assert.equal(profile.name, 'Asha')
  assert.equal(profile.isMe, false)
  assert.equal(profile.visible, true)
  assert.deepEqual(profile.periods[0], { period: 'day', seconds: 0, place: null, participants: 0 })
  assert.deepEqual(profile.periods.map(({ period }) => period), ['day', 'week', 'month', 'year'])
})

test('a hidden profile, an unknown one and a malformed address give the same answer', async () => {
  const client = fakeSupabase()
  client.functions.lifeos_public_profile = () => []
  assert.equal(await getPublicProfile(client, ID), null)
  assert.equal(await getPublicProfile(client, 'not-an-id'), null)
  assert.equal(client.calls.length, 1, 'a malformed id never reaches the database')
})

test('the owner still sees a hidden profile', async () => {
  const client = fakeSupabase()
  client.functions.lifeos_public_profile = () => profileRows({ is_me: true, on_leaderboard: false, seconds: 0, place: null, participants: 0 })
  const profile = await getPublicProfile(client, ID)
  assert.deepEqual([profile.isMe, profile.visible], [true, false])
})

test('a failed profile read is an error, not a missing page', async () => {
  const client = fakeSupabase()
  client.fail({ name: 'lifeos_public_profile' })
  await assert.rejects(getPublicProfile(client, ID), /profile/i)
})
