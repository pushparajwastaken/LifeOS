import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'

const { ensureProfile } = await load('src/data/client.ts')
const { exportFileName } = await load('../features/settings/settings-domain.ts')

test('a new account starts in the phone\'s timezone, and an existing profile is left alone', async () => {
  const sent = []
  const client = { from: (table) => ({ upsert: async (row, options) => { sent.push([table, row, options]); return { error: null } } }) }
  const user = { id: 'user-1', email: '', user_metadata: { display_name: 'Zoë' } }
  assert.equal(await ensureProfile(client, user, 'Asia/Kolkata'), true)
  await ensureProfile(client, { ...user, user_metadata: {} }, null)
  const options = { onConflict: 'id', ignoreDuplicates: true }
  assert.deepEqual(sent, [
    ['profiles', { id: 'user-1', display_name: 'Zoë', timezone: 'Asia/Kolkata' }, options],
    ['profiles', { id: 'user-1', display_name: 'Your space' }, options],
  ])
})

test('exports are named the way sign-out looks for them', () => {
  assert.match(exportFileName(new Date()), /^lifeos-export-/)
})
