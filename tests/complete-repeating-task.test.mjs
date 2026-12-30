import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'
import { normalize, splitStatements, stripComments } from './helpers/sql-statements.mjs'

const { setTaskStatusAction } = await load('features/tasks/task-actions.ts')
const { completeTaskAction } = await load('features/dashboard/dashboard-actions.ts')
const { QUEST_NOTICES } = await load('features/quests/quest-notices.ts')

const ID = '11111111-1111-4111-8111-111111111111'
const SUBJECT = '22222222-2222-4222-8222-222222222222'
const FUNCTION = 'lifeos_complete_repeating_task'
const repeating = (extra) => ({ id: ID, user_id: 'user-1', title: 'Water plants', description: 'Balcony', priority: 'high', pillar: 'physical', estimated_minutes: 10, status: 'todo', due_at: '2026-01-05T09:00:00Z', recurrence: { every: 'daily' }, subject_id: SUBJECT, completed_at: null, ...extra })
const setup = (task) => fakeSupabase({ profiles: [], tasks: [task] })

/** What the migration's function does, for the fake client. */
function withFunction(client) {
  client.functions[FUNCTION] = ({ p_task_id, p_expected_due_at, p_next_due_at }) => {
    const task = client.tables.tasks.find((row) => row.id === p_task_id && ['todo', 'in_progress'].includes(row.status) && row.due_at === p_expected_due_at)
    if (!task) return false
    Object.assign(task, { status: 'done', completed_at: new Date().toISOString() })
    client.tables.tasks.push({ ...task, id: 'next', status: 'todo', completed_at: null, due_at: p_next_due_at })
    return true
  }
  return client
}

const pages = [
  ['Tasks', setTaskStatusAction, { taskId: ID, intent: 'complete' }, { repeat: 'task-complete-repeat', once: 'task-complete' }],
  ['Home', completeTaskAction, { taskId: ID }, { repeat: 'task-completed-repeat', once: 'task-completed' }],
]

for (const [page, action, fields, notice] of pages) {
  const run = async (client) => new URL(await runAction(action, client, fields), 'http://x').searchParams.get('notice')

  test(`${page}: the database function completes the task and adds the next one together`, async () => {
    const client = withFunction(setup(repeating()))
    assert.equal(await run(client), notice.repeat)
    assert.equal(client.tables.tasks.length, 2)
    assert.deepEqual(client.calls.filter((call) => call.operation !== 'select').map((call) => call.operation), ['rpc'])
  })

  test(`${page}: without the migration the two steps still work`, async () => {
    const client = setup(repeating())
    assert.equal(await run(client), notice.repeat)
    const [done, next] = client.tables.tasks
    assert.equal(done.status, 'done')
    assert.ok(done.completed_at)
    assert.deepEqual([next.title, next.description, next.priority, next.pillar, next.estimated_minutes, next.status, next.recurrence], ['Water plants', 'Balcony', 'high', 'physical', 10, 'todo', { every: 'daily' }])
    assert.equal(next.subject_id, SUBJECT)
    assert.match(next.due_at, /T09:00:00/)
    assert.ok(Date.parse(next.due_at) > Date.now() - 86_400_000)
  })

  test(`${page}: without the migration, a missing next task is reported`, async () => {
    const client = setup(repeating())
    client.fail({ table: 'tasks', operation: 'insert' })
    assert.equal(await run(client), 'task-complete-repeat-failed')
    assert.equal(client.tables.tasks[0].status, 'done')
  })

  test(`${page}: a failing database function changes nothing and says so`, async () => {
    const client = withFunction(setup(repeating()))
    client.fail({ operation: 'rpc' })
    assert.equal(await run(client), 'save-failed')
    assert.equal(client.tables.tasks[0].status, 'todo')
    assert.equal(client.tables.tasks.length, 1)
  })

  test(`${page}: a second submit adds nothing`, async () => {
    for (const client of [withFunction(setup(repeating())), setup(repeating())]) {
      await run(client)
      assert.equal(await run(client), notice.once)
      assert.equal(client.tables.tasks.length, 2)
    }
  })

  test(`${page}: a task that does not repeat needs neither the function nor the profile`, async () => {
    const client = setup(repeating({ recurrence: null }))
    client.fail({ table: 'profiles' })
    assert.equal(await run(client), notice.once)
    assert.equal(client.tables.tasks.length, 1)
    assert.ok(!client.calls.some((call) => call.operation === 'rpc'))
  })

  test(`${page}: missing, cancelled and unreadable tasks`, async () => {
    assert.equal(await run(fakeSupabase({ tasks: [] })), 'record-not-found')
    assert.equal(await run(setup(repeating({ status: 'cancelled' }))), 'task-unchanged')
    const broken = setup(repeating())
    broken.fail({ table: 'tasks', operation: 'select' })
    assert.equal(await run(broken), 'save-failed')
  })
}

test('the new notice tells the user what to do', () => {
  assert.equal(QUEST_NOTICES['task-complete-repeat-failed'].tone, 'error')
})

test('the migration adds one function that runs with the caller\'s rights', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261222100000_complete_repeating_task.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const statements = splitStatements(stripComments(sql)).map(normalize)
  assert.equal(statements.length, 5)
  const [preconditions, create, comment, revoke, grant] = statements
  assert.match(preconditions, /^do \$preconditions\$/)
  assert.match(create, new RegExp(`^create function public\\.${FUNCTION}\\(p_task_id uuid, p_expected_due_at timestamptz, p_next_due_at timestamptz\\) returns boolean`))
  assert.match(create, /security invoker/)
  assert.doesNotMatch(create, /security definer/)
  assert.match(create, /set search_path = ''/)
  assert.match(create, /user_id = \(select auth\.uid\(\)\)/)
  assert.match(create, /due_at is not distinct from p_expected_due_at/)
  assert.match(create, /status in \('todo', 'in_progress'\)/)
  assert.match(create, /recurrence is not null/)
  assert.ok(create.indexOf('update public.tasks') < create.indexOf('insert into public.tasks'))
  assert.match(comment, /^comment on function/)
  assert.match(revoke, new RegExp(`^revoke all on function public\\.${FUNCTION}\\(uuid, timestamptz, timestamptz\\) from public, anon$`))
  assert.match(grant, new RegExp(`^grant execute on function public\\.${FUNCTION}\\(uuid, timestamptz, timestamptz\\) to authenticated$`))
})
