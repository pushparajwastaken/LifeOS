import assert from 'node:assert/strict'
import test from 'node:test'
import { PREVIEW_HABITS, PREVIEW_START, PREVIEW_TASKS, previewView, updatePreview } from '../features/landing/preview-domain.ts'

const run = (...actions) => actions.reduce(updatePreview, PREVIEW_START)
const done = (id) => ({ type: 'task-done', id })
const IDS = PREVIEW_TASKS.map((task) => task.id)

test('the preview starts with one task now, the rest next, and one habit done', () => {
  const view = previewView(PREVIEW_START)
  assert.equal(view.now.id, IDS[0])
  assert.deepEqual(view.next.map((task) => task.id), IDS.slice(1))
  assert.equal(view.habitsDone, 1)
  assert.equal(view.message, '')
})

test('finishing the current task brings up the next one', () => {
  const view = previewView(run(done(IDS[0])))
  assert.equal(view.now.id, IDS[1])
  assert.deepEqual(view.next.map((task) => task.id), IDS.slice(2))
  assert.equal(view.tasksDoneThisWeek, previewView(PREVIEW_START).tasksDoneThisWeek + 1)
  assert.equal(view.message, `${PREVIEW_TASKS[0].title}: done. Now: ${PREVIEW_TASKS[1].title}.`)
})

test('ticking a task further down removes only that one', () => {
  const view = previewView(run(done(IDS[2])))
  assert.equal(view.now.id, IDS[0])
  assert.deepEqual(view.next.map((task) => task.id), [IDS[1], IDS[3]])
})

test('a task is counted once, and an unknown one is ignored', () => {
  assert.deepEqual(run(done(IDS[0]), done(IDS[0])), run(done(IDS[0])))
  assert.deepEqual(run(done('nope')), PREVIEW_START)
})

test('finishing everything leaves nothing waiting, and starting again brings it all back', () => {
  const all = IDS.map(done)
  const view = previewView(run(...all))
  assert.equal(view.now, undefined)
  assert.deepEqual(view.next, [])
  assert.match(view.message, /nothing waiting/i)
  const again = run(...all, { type: 'habit', id: PREVIEW_HABITS[0].id, done: true }, { type: 'start-again' })
  assert.deepEqual({ ...again, message: '' }, PREVIEW_START)
})

test('a habit can be completed and undone', () => {
  const { id, name } = PREVIEW_HABITS[0]
  const complete = run({ type: 'habit', id, done: true })
  assert.equal(previewView(complete).habitsDone, 2)
  assert.equal(complete.message, `${name}: completed.`)
  assert.equal(previewView(updatePreview(complete, { type: 'habit', id, done: true })).habitsDone, 2)
  const undone = updatePreview(complete, { type: 'habit', id, done: false })
  assert.equal(previewView(undone).habitsDone, 1)
  assert.equal(undone.message, `${name}: check-in removed.`)
})
