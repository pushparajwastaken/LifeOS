import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { PAGE_SIZE, fetchAllRows } from '../lib/paging.ts'
import { API_ROW_CAP, fakeSupabase } from './helpers/fake-supabase.mjs'

const rows = (count) => Array.from({ length: count }, (_, i) => ({ id: String(i).padStart(6, '0'), user_id: 'user-1', day: '2026-01-01' }))
const all = (db, options) => fetchAllRows(() => db.from('items').select('id').eq('user_id', 'user-1').order('day'), options)

test('a page is never larger than the API row cap', () => {
  const config = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8')
  const cap = Number(config.match(/^max_rows = (\d+)$/m)[1])
  assert.ok(PAGE_SIZE <= cap)
  assert.equal(API_ROW_CAP, cap)
})

test('returns every row past the cap, once each, even when the visible order has ties', async () => {
  const result = await all(fakeSupabase({ items: rows(2350) }), { max: 5000 })
  assert.equal(result.data.length, 2350)
  assert.equal(new Set(result.data.map((row) => row.id)).size, 2350)
  assert.equal(result.truncated, false)
  assert.equal(result.error, null)
})

test('every page is ordered by a unique key last', async () => {
  const db = fakeSupabase({ items: rows(1500) })
  await all(db, { max: 5000 })
  assert.equal(db.calls.length, 2)
  for (const call of db.calls) assert.deepEqual(call.orders, ['day', 'id'])
})

test('truncated is true only when rows were really left out', async () => {
  const exact = await all(fakeSupabase({ items: rows(2000) }), { max: 2000 })
  assert.deepEqual([exact.data.length, exact.truncated], [2000, false])
  const over = await all(fakeSupabase({ items: rows(2001) }), { max: 2000 })
  assert.deepEqual([over.data.length, over.truncated], [2000, true])
})

test('small results take one request', async () => {
  const db = fakeSupabase({ items: rows(3) })
  await all(db, { max: 5000 })
  assert.equal(db.calls.length, 1)
})

test('an error on a later page is reported, not hidden', async () => {
  const db = fakeSupabase({ items: rows(1500) })
  let reads = 0
  db.fail(() => (reads += 1) > 1)
  const result = await all(db, { max: 5000 })
  assert.ok(result.error)
  assert.equal(result.data.length, 1000)
})

test('tables without an id use their own key', async () => {
  const db = fakeSupabase({ items: rows(1) })
  await fetchAllRows(() => db.from('items').select('*'), { max: 10, key: ['quest_id', 'resource_id'] })
  assert.deepEqual(db.calls[0].orders, ['quest_id', 'resource_id'])
})

test('no service asks for more than the row cap with a plain limit', () => {
  const root = new URL('../features/', import.meta.url)
  const services = readdirSync(root, { recursive: true }).map((file) => file.replaceAll('\\', '/')).filter((file) => file.endsWith('-service.ts'))
  assert.ok(services.length > 10)
  const over = []
  for (const file of services) {
    const source = readFileSync(new URL(file, root), 'utf8')
    for (const [, raw] of source.matchAll(/\.limit\(([^)]*)\)/g)) {
      const value = Number(source.match(new RegExp(`const ${raw} = (\\d+)`))?.[1] ?? raw)
      if (value >= 1000) over.push(`${file}: .limit(${raw})`)
    }
  }
  assert.deepEqual(over, [])
})
