import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { USER, phone } from './helpers/local.mjs'

const { createSync, sameValue } = await load('src/offline/sync.ts')

/** A server and its phones. `net.fault(step)` may return 'before' (never arrives) or 'after' (saved, answer lost). */
async function world(count = 1) {
  const server = await phone()
  const net = { fault: () => null, steps: 0, status: null }
  const wrap = (query) => new Proxy(query, {
    get(target, name) {
      if (name === 'then') return async (done, failed) => {
        try {
          net.steps += 1
          if (net.status) return done({ data: null, error: { code: net.status === 401 ? 'no_session' : 'x' }, status: net.status })
          const fault = net.fault(net.steps)
          if (fault === 'before') throw new TypeError('Network request failed')
          const answer = await target
          if (fault === 'after') throw new TypeError('Network request failed')
          return done(answer)
        } catch (error) { return failed(error) }
      }
      const value = target[name]
      return typeof value === 'function' ? (...args) => { const next = value.apply(target, args); return next === target ? wrap(target) : next } : value
    },
  })
  const remote = { from: (table) => wrap(server.client.from(table)) }
  const phones = []
  for (let index = 0; index < count; index += 1) {
    const own = await phone()
    await own.store.change((draft) => { draft.set('profiles', USER, null); return { result: null, remove: own.store.edits.map(({ id }) => id) } })
    const sync = createSync({ store: own.store, remote, newId: randomUUID, clockOffset: () => own.offset ?? 0 })
    phones.push(Object.assign(own, { sync: () => sync.run() }))
    assert.deepEqual(await phones[index].sync(), { state: 'done' })
  }
  return { server, net, phones }
}
const add = async (device, title, values = {}) => (await device.client.from('tasks').insert({ user_id: USER, title, ...values }).select('id').single()).data.id
const edit = (device, id, values) => device.client.from('tasks').update(values).eq('id', id)
const task = (device, id) => device.rows('tasks').find((row) => row.id === id)
const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

test('work done offline reaches the server and the other phone', async () => {
  const { server, net, phones: [a, b] } = await world(2)
  net.fault = () => 'before'
  const id = await add(a, 'Read')
  assert.deepEqual(await a.sync(), { state: 'offline' })
  assert.equal(a.store.edits.length, 1)
  net.fault = () => null
  assert.deepEqual(await a.sync(), { state: 'done' })
  assert.equal(a.store.edits.length, 0)
  await b.sync()
  assert.equal(task(server, id).title, 'Read')
  assert.equal(task(b, id).title, 'Read')
})

test('different fields changed on two phones are merged', async () => {
  const { server, phones: [a, b] } = await world(2)
  const id = await add(a, 'Read'); await a.sync(); await b.sync()
  await edit(a, id, { title: 'Read more' })
  await edit(b, id, { priority: 'high' })
  await a.sync(); await b.sync(); await a.sync()
  for (const device of [server, a, b]) assert.deepEqual([task(device, id).title, task(device, id).priority], ['Read more', 'high'])
  assert.equal(a.store.kept.length + b.store.kept.length, 0)
})

test('a newer edit of another field does not make an older one win', async () => {
  const { server, phones: [a, b] } = await world(2)
  const id = await add(a, 'Start'); await a.sync(); await b.sync()
  await edit(a, id, { title: 'Older' }); await pause()
  await edit(b, id, { title: 'Newer' }); await pause()
  await edit(a, id, { priority: 'high' })
  await a.sync(); await b.sync()
  assert.deepEqual([task(server, id).title, task(server, id).priority], ['Newer', 'high'])
  assert.deepEqual(b.store.kept.map(({ reason, values }) => [reason, values.title]), [['replaced', 'Older']])
})

test('deleting a record wins over an older edit that was sent first, and loses to a newer one', async () => {
  for (const deleteLast of [true, false]) {
    const { server, phones: [a, b] } = await world(2)
    const id = await add(a, 'Start'); await a.sync(); await b.sync()
    const steps = [() => edit(a, id, { title: 'Changed' }), () => b.client.from('tasks').delete().eq('id', id)]
    for (const step of deleteLast ? steps : steps.reverse()) { await step(); await pause() }
    await a.sync(); await b.sync()
    assert.equal(task(server, id)?.title, deleteLast ? undefined : 'Changed')
    assert.deepEqual(b.store.kept.map(({ reason }) => reason), [deleteLast ? 'replaced' : 'newer-elsewhere'])
  }
})

test('a phone with a wrong clock does not win by it', async () => {
  const { server, phones: [a, b] } = await world(2)
  const id = await add(a, 'Start'); await a.sync(); await b.sync()
  await edit(a, id, { title: 'Older' }); await pause()
  await edit(b, id, { title: 'Newer' })
  // Phone A is an hour ahead: its edits carry later times, and its offset says so.
  await a.store.change(() => ({ result: null, add: a.store.edits.map((item) => ({ ...item, at: new Date(Date.parse(item.at) + 3_600_000).toISOString() })) }))
  a.offset = -3_600_000
  await a.sync(); await b.sync()
  assert.equal(task(server, id).title, 'Newer')
})

for (const firstToSend of [1, 0]) {
  test(`the newer edit of the same field wins and the other is kept (${firstToSend ? 'newer' : 'older'} sent first)`, async () => {
    const { server, phones } = await world(2)
    const id = await add(phones[0], 'Start'); await phones[0].sync(); await phones[1].sync()
    await edit(phones[0], id, { title: 'Older' }); await pause()
    await edit(phones[1], id, { title: 'Newer' }); await pause()
    await phones[firstToSend].sync(); await phones[1 - firstToSend].sync(); await phones[firstToSend].sync()
    const kept = phones.flatMap(({ store }) => store.kept)
    assert.equal(kept.length, 1)
    assert.equal(kept[0].values.title, task(server, id).title === 'Newer' ? 'Older' : 'Newer')
    assert.equal(task(server, id).title, 'Newer')
  })
}

test('a lost connection at any step loses nothing and saves nothing twice', async () => {
  for (const kind of ['before', 'after']) for (let at = 1; at <= 14; at += 1) {
    const { server, net, phones: [a] } = await world()
    const repeating = await add(a, 'Water', { recurrence: { every: 'daily' }, due_at: '2026-01-01T10:00:00Z' })
    await a.sync()
    const id = await add(a, 'Read'); await edit(a, id, { title: 'Read more' }); await edit(a, id, { title: 'Read most' })
    const gone = await add(a, 'Gone'); await a.client.from('tasks').delete().eq('id', gone)
    await a.client.rpc('lifeos_complete_repeating_task', { p_task_id: repeating, p_expected_due_at: '2026-01-01T10:00:00Z', p_next_due_at: '2027-01-02T10:00:00Z' })
    net.steps = 0
    net.fault = (step) => (step === at ? kind : null)
    await a.sync()
    net.fault = () => null
    assert.deepEqual(await a.sync(), { state: 'done' })
    const titles = (device) => device.rows('tasks').map(({ title, status }) => `${title} ${status}`).sort()
    assert.deepEqual(titles(server), ['Read most todo', 'Water done', 'Water todo'], `${kind} step ${at}`)
    assert.deepEqual(titles(a), titles(server))
    assert.deepEqual(a.store.kept, [], `${kind} step ${at}`)
  }
})

test('a repeating task finished on two phones gets one next task', async () => {
  const { server, phones: [a, b] } = await world(2)
  const id = await add(a, 'Water', { recurrence: { every: 'daily' }, due_at: '2026-01-01T10:00:00Z' }); await a.sync(); await b.sync()
  for (const device of [a, b]) {
    await device.client.rpc('lifeos_complete_repeating_task', { p_task_id: id, p_expected_due_at: '2026-01-01T10:00:00Z', p_next_due_at: '2027-01-02T10:00:00Z' })
    await pause()
  }
  await a.sync(); await b.sync(); await a.sync()
  for (const device of [server, a, b]) assert.deepEqual(device.rows('tasks').map(({ status }) => status).sort(), ['done', 'todo'])
})

test('editing a record that was deleted elsewhere keeps the edit for the user', async () => {
  const { phones: [a, b] } = await world(2)
  const id = await add(a, 'Read'); await a.sync(); await b.sync()
  await a.client.from('tasks').delete().eq('id', id); await a.sync()
  await edit(b, id, { title: 'Read more' }); await b.sync()
  assert.equal(task(b, id), undefined)
  assert.deepEqual(b.store.kept.map(({ reason, values }) => [reason, values.title]), [['deleted-elsewhere', 'Read more']])
})

test('an ended session keeps every unsent edit', async () => {
  const { net, phones: [a] } = await world()
  await add(a, 'Read')
  net.status = 401
  assert.deepEqual(await a.sync(), { state: 'signed-out' })
  net.status = 503
  assert.deepEqual(await a.sync(), { state: 'offline' })
  assert.equal(a.store.edits.length, 1)
})

test('an edit the server refuses is set aside, and later edits still go', async () => {
  const { server, phones: [a, b] } = await world(2)
  const review = { user_id: USER, review_date: '2026-12-01' }
  await a.client.from('daily_reviews').insert(review); await b.client.from('daily_reviews').insert(review)
  const id = await add(b, 'Read')
  await a.sync(); assert.deepEqual(await b.sync(), { state: 'done' })
  assert.deepEqual(b.store.kept.map(({ reason, table }) => [reason, table]), [['refused', 'daily_reviews']])
  assert.equal(task(server, id).title, 'Read')
  assert.equal(b.rows('daily_reviews').length, 1)
})

test('many new or deleted rows go in a few requests, and a problem row does not hold up the others', async () => {
  const { server, net, phones: [a, b] } = await world(2)
  const many = (device, name) => device.client.from('tasks').insert(Array.from({ length: 450 }, (_, index) => ({ user_id: USER, title: `${name} ${index}` }))).select('id')
  net.steps = 0
  const ids = (await many(a, 'Task')).data.map(({ id }) => id)
  await a.sync()
  assert.equal(server.rows('tasks').length, 450)
  const reads = net.steps - 3
  await b.sync()
  // One of the rows about to be deleted was changed on the other phone, later than the delete.
  await a.client.from('tasks').delete().in('id', ids.slice(0, 250)); await pause()
  await edit(b, ids[3], { title: 'Still needed' }); await b.sync()
  net.steps = 0
  assert.deepEqual(await a.sync(), { state: 'done' })
  assert.ok(net.steps - reads < 12, `${net.steps - reads} requests`)
  assert.equal(server.rows('tasks').length, 201)
  assert.equal(task(a, ids[3]).title, 'Still needed')
  assert.deepEqual(a.store.kept.map(({ reason }) => reason), ['newer-elsewhere'])

  // The server refuses one of these new rows.
  await a.client.from('daily_reviews').insert(['2026-12-01', '2026-12-02', '2026-12-03'].map((review_date) => ({ user_id: USER, review_date })))
  await b.client.from('daily_reviews').insert({ user_id: USER, review_date: '2026-12-02' }); await b.sync()
  assert.deepEqual(await a.sync(), { state: 'done' })
  assert.equal(server.rows('daily_reviews').length, 3)
  assert.deepEqual(a.store.kept.map(({ reason }) => reason), ['newer-elsewhere', 'refused'])
})

test('a connection lost in the middle of a group loses nothing', async () => {
  for (const kind of ['before', 'after']) for (let at = 1; at <= 5; at += 1) {
    const { server, net, phones: [a] } = await world()
    const added = await a.client.from('tasks').insert(['A', 'B', 'C'].map((title) => ({ user_id: USER, title }))).select('id')
    await a.sync()
    await a.client.from('tasks').insert(['D', 'E'].map((title) => ({ user_id: USER, title })))
    await a.client.from('tasks').delete().in('id', added.data.slice(0, 2).map(({ id }) => id))
    net.steps = 0
    net.fault = (step) => (step === at ? kind : null)
    await a.sync()
    net.fault = () => null
    assert.deepEqual(await a.sync(), { state: 'done' })
    assert.deepEqual(server.rows('tasks').map(({ title }) => title).sort(), ['C', 'D', 'E'], `${kind} step ${at}`)
    assert.deepEqual(a.store.kept, [])
  }
})

test('a change made while data is loading is not overwritten', async () => {
  const { net, phones: [a] } = await world()
  const id = await add(a, 'Read'); await a.sync()
  let changed = null
  net.steps = 0
  net.fault = () => { changed ??= edit(a, id, { title: 'Read more' }).then((answer) => answer); return null }
  await a.sync(); await changed
  assert.equal(task(a, id).title, 'Read more')
  await a.sync()
  assert.equal(a.store.edits.length, 0)
})

test('values the server writes differently are still the same value', () => {
  assert.equal(sameValue('tasks', 'due_at', '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00+00:00'), true)
  assert.equal(sameValue('habits', 'schedule', { a: 1, b: 2 }, { b: 2, a: 1 }), true)
  assert.equal(sameValue('tasks', 'pillar', null, undefined), true)
})
