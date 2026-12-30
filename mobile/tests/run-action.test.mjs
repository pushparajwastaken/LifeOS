import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'

const { setClient } = await load('src/platform/supabase-server.ts')
const { runAction } = await load('src/platform/run-action.ts')
const { createTaskPageAction, setTaskStatusAction } = await load('../features/tasks/task-actions.ts')

const TASK = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b'

/** A stand-in database: records each request and answers from `answers`, in order. */
function client(answers) {
  const log = []
  const from = (table) => {
    const steps = [table]
    const query = new Proxy({}, {
      get(_, name) {
        if (name === 'then') return (resolve) => { log.push(steps); resolve(answers.shift()) }
        return (...args) => { steps.push([name, ...args]); return query }
      },
    })
    return query
  }
  return { log, value: { from, auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } } }
}

test('the website action adds a task from the app, with the due time in the profile timezone', async () => {
  const { log, value } = client([{ data: { display_name: 'A', timezone: 'Asia/Kolkata' }, error: null }, { error: null }])
  setClient(value)
  const result = await runAction(createTaskPageAction, { title: ' Read ', dueDate: '2027-01-05', dueTime: '09:30' })
  assert.deepEqual(result, { path: '/tasks', notice: 'task-created' })
  const row = log[1][1][1]
  assert.equal(row.title, 'Read')
  assert.equal(row.user_id, 'user-1')
  assert.equal(row.due_at, '2027-01-05T04:00:00.000Z')
})

test('invalid input is reported without reaching the database', async () => {
  const { log, value } = client([])
  setClient(value)
  assert.equal((await runAction(createTaskPageAction, { title: '' })).notice, 'task-invalid')
  assert.equal(log.length, 0)
})

test('completing a task and a failed save give different notices', async () => {
  const open = { data: { title: 'Read', status: 'todo', recurrence: null, due_at: null }, error: null }
  setClient(client([open, { data: { id: TASK }, error: null }]).value)
  assert.equal((await runAction(setTaskStatusAction, { taskId: TASK, intent: 'complete' })).notice, 'task-complete')
  setClient(client([open, { data: null, error: { code: '500' } }]).value)
  assert.equal((await runAction(setTaskStatusAction, { taskId: TASK, intent: 'complete' })).notice, 'save-failed')
})

test('an unexpected failure is thrown, not reported as saved', async () => {
  setClient({ auth: { getUser: async () => { throw new Error('broken') } } })
  await assert.rejects(runAction(createTaskPageAction, { title: 'Read' }), /broken/)
})
