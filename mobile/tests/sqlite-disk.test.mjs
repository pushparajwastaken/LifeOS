import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { USER, phone } from './helpers/local.mjs'

const { openSqliteDisk } = await load('src/offline/sqlite-disk.ts')

function nodeSql(database) {
  const run = async (sql, values) => database.prepare(sql).run(...values)
  return {
    failAt: Infinity,
    exec: async (sql) => database.exec(sql),
    run,
    all: async (sql) => database.prepare(sql).all(),
    async together(work) {
      let count = 0
      database.exec('begin')
      try {
        await work({ run: (...input) => { count += 1; if (count === this.failAt) throw new Error('disk full'); return run(...input) } })
        database.exec('commit')
      } catch (error) { database.exec('rollback'); throw error }
    },
  }
}

test('records and edits survive a restart, and an updated edit keeps its turn', async () => {
  const sql = nodeSql(new DatabaseSync(':memory:'))
  const first = await phone({ disk: await openSqliteDisk(sql) })
  await first.client.from('tasks').insert([{ user_id: USER, title: 'A “quoted” é' }, { user_id: USER, title: 'B' }])
  const [, a] = first.store.edits
  await first.store.change(() => ({ result: null, add: [{ ...a, at: 'later' }] }))
  const again = await phone({ disk: await openSqliteDisk(sql) })
  assert.deepEqual(again.store.edits, first.store.edits)
  assert.equal(again.store.edits[1].at, 'later')
  assert.deepEqual(new Set(again.rows('tasks').map(({ title }) => title)), new Set(['A “quoted” é', 'B']))
})

test('a failure half-way saves neither the record nor its edit', async () => {
  const sql = nodeSql(new DatabaseSync(':memory:'))
  const { client } = await phone({ disk: await openSqliteDisk(sql) })
  sql.failAt = 2
  await assert.rejects(async () => { await client.from('tasks').insert({ user_id: USER, title: 'A' }) }, /disk full/)
  sql.failAt = Infinity
  const again = await phone({ disk: await openSqliteDisk(sql) })
  assert.deepEqual([again.rows('tasks').length, again.store.edits.length], [0, 1])
})
