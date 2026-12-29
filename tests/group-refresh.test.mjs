import assert from 'node:assert/strict'
import test from 'node:test'
import { pollWhileVisible, withTimeout } from '../features/groups/group-refresh.ts'

const EVERY = 30_000
const settle = async () => { for (let turn = 0; turn < 5; turn += 1) await Promise.resolve() }

function fakePage(visibilityState = 'visible') {
  const page = new EventTarget()
  page.visibilityState = visibilityState
  page.become = (state) => {
    page.visibilityState = state
    page.dispatchEvent(new Event('visibilitychange'))
  }
  return page
}

function start(t, { page = fakePage(), firstIn = EVERY, run = async () => {} } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  let runs = 0
  const stop = pollWhileVisible({ page, every: EVERY, firstIn, run: () => { runs += 1; return run() } })
  const pass = async (ms) => { t.mock.timers.tick(ms); await settle() }
  return { page, stop, pass, runs: () => runs }
}

test('refreshes every 30 seconds while the page is visible', async (t) => {
  const { pass, runs } = start(t)
  await pass(EVERY - 1)
  assert.equal(runs(), 0)
  await pass(1)
  assert.equal(runs(), 1)
  await pass(EVERY)
  assert.equal(runs(), 2)
})

test('stops while hidden and catches up at once when shown again', async (t) => {
  const { page, pass, runs } = start(t)
  await pass(EVERY)
  page.become('hidden')
  await pass(EVERY * 10)
  assert.equal(runs(), 1)
  page.become('visible')
  await pass(0)
  assert.equal(runs(), 2)
})

test('switching tabs quickly does not cause extra refreshes', async (t) => {
  const { page, pass, runs } = start(t)
  for (let turn = 0; turn < 10; turn += 1) {
    page.become('hidden')
    page.become('visible')
    await pass(1000)
  }
  assert.equal(runs(), 0)
  await pass(EVERY - 10_000)
  assert.equal(runs(), 1)
})

test('a page opened in the background waits until it is seen', async (t) => {
  const { page, pass, runs } = start(t, { page: fakePage('hidden') })
  await pass(EVERY * 3)
  assert.equal(runs(), 0)
  page.become('visible')
  await pass(0)
  assert.equal(runs(), 1)
})

test('a slow refresh never overlaps the next one, and a failed one does not end the updates', async (t) => {
  let finish
  const { page, pass, runs } = start(t, { run: () => new Promise((_, reject) => { finish = () => reject(new Error('offline')) }) })
  await pass(EVERY)
  await pass(EVERY * 3)
  page.become('hidden')
  page.become('visible')
  await pass(EVERY)
  assert.equal(runs(), 1)
  finish()
  await settle()
  await pass(EVERY)
  assert.equal(runs(), 2)
})

test('nothing runs after the page is left, even when a refresh was under way', async (t) => {
  let finish
  const { page, stop, pass, runs } = start(t, { run: () => new Promise((resolve) => { finish = resolve }) })
  await pass(EVERY)
  stop()
  finish()
  await settle()
  page.become('hidden')
  page.become('visible')
  await pass(EVERY * 3)
  assert.equal(runs(), 1)
})

test('data that is already old when the page opens is refreshed sooner', async (t) => {
  const { pass, runs } = start(t, { firstIn: 0 })
  await pass(0)
  assert.equal(runs(), 1)
})

test('a refresh that never answers counts as failed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const waiting = assert.rejects(withTimeout(new Promise(() => {}), 15_000), /15000 ms/)
  t.mock.timers.tick(15_000)
  await waiting
  assert.equal(await withTimeout(Promise.resolve('data'), 15_000), 'data')
})
