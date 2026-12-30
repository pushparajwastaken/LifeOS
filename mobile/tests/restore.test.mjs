import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { USER, memoryDisk, phone } from './helpers/local.mjs'

const { describeKept, forgetKept, restoreKept } = await load('src/offline/restore.ts')

async function withKept(reason, values, { deleted = false } = {}) {
  const disk = memoryDisk()
  const device = await phone({ disk })
  const { id } = (await device.client.from('tasks').insert({ user_id: USER, title: 'Now', priority: 'high' }).select('id').single()).data
  const row = device.store.get('tasks', id)
  if (deleted) await device.client.from('tasks').delete().eq('id', id)
  const item = { id: 'kept-1', at: '2026-12-29T10:00:00Z', table: 'tasks', key: id, reason, values: typeof values === 'function' ? values(row) : values }
  await device.store.change(() => ({ result: null, keep: [item], remove: device.store.edits.map((edit) => edit.id) }))
  return { ...device, disk, id, item }
}

test('a replaced version is described in words and restored as a new edit', async () => {
  const { store, client, disk, id, item } = await withKept('replaced', { title: 'Before', field_times: {}, user_id: USER })
  const shown = describeKept(store, item)
  assert.equal(shown.title, 'Task: Now')
  assert.deepEqual(shown.fields, [{ name: 'Title', value: 'Before' }])
  assert.equal(await restoreKept(store, client, item.id), true)
  assert.deepEqual([store.get('tasks', id).title, store.get('tasks', id).priority], ['Before', 'high'])
  assert.deepEqual(store.edits.map(({ kind, values }) => [kind, values]), [['update', { title: 'Before' }]])
  assert.equal(store.kept.length, 0)
  assert.equal((await disk.load()).kept.length, 0)
})

test('a deleted record comes back whole, with its id', async () => {
  const { store, client, id, item } = await withKept('deleted-elsewhere', (row) => ({ ...row, title: 'Changed' }), { deleted: true })
  assert.equal(await restoreKept(store, client, item.id), true)
  assert.deepEqual([store.get('tasks', id).title, store.get('tasks', id).priority], ['Changed', 'high'])
  assert.deepEqual(store.edits.map(({ kind }) => kind), ['insert'])
})

test('a version that no longer fits stays in the list', async () => {
  const { store, client, item } = await withKept('refused', { priority: 'low' }, { deleted: true })
  assert.equal(await restoreKept(store, client, item.id), false)
  assert.equal(store.kept.length, 1)
  assert.equal(store.edits.length, 0)
})

test('a deletion that lost can only be taken off the list', async () => {
  const { store, item } = await withKept('newer-elsewhere', {})
  assert.equal(describeKept(store, item).canRestore, false)
  await forgetKept(store, item.id)
  assert.equal(store.kept.length, 0)
})
