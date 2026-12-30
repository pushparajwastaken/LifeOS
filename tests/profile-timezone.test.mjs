import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { readPreferences } = await load('features/settings/preferences-domain.ts')
const { readProfile } = await load('lib/profile.ts')
const { getPageSession } = await load('lib/page-session.ts')
const { getDashboardData } = await load('features/dashboard/dashboard-service.ts')
const { getHabitManagementData } = await load('features/habits/habit-service.ts')

const USER = 'user-1'
const ID = '11111111-1111-4111-8111-111111111111'
const TODAY = new Date().toISOString().slice(0, 10)
const LONG_AGO = '2020-01-01T00:00:00Z'
const own = (extra) => ({ id: ID, user_id: USER, created_at: LONG_AGO, ...extra })

test('a saved timezone and name are read', async () => {
  const client = fakeSupabase({ profiles: [{ id: USER, timezone: 'Asia/Kolkata', display_name: ' Sam ' }] })
  assert.deepEqual(await readProfile(client, USER), { timeZone: 'Asia/Kolkata', displayName: 'Sam', preferences: readPreferences(null) })
})

test('no saved timezone means UTC; a failed read is not the same thing', async () => {
  const nothingSaved = { timeZone: 'UTC', displayName: '', preferences: readPreferences(null) }
  assert.deepEqual(await readProfile(fakeSupabase({ profiles: [] }), USER), nothingSaved)
  assert.deepEqual(await readProfile(fakeSupabase({ profiles: [{ id: USER, timezone: null }] }), USER), nothingSaved)
  const broken = fakeSupabase({ profiles: [{ id: USER, timezone: 'Asia/Kolkata' }] })
  broken.fail({ table: 'profiles' })
  assert.equal(await readProfile(broken, USER), null)
})

test('one failed profile read is retried', async () => {
  const client = fakeSupabase({ profiles: [{ id: USER, timezone: 'Asia/Kolkata' }] })
  let failed = false
  client.fail((call) => call.table === 'profiles' && !failed && (failed = true))
  assert.equal((await readProfile(client, USER)).timeZone, 'Asia/Kolkata')
})

test('pages stop instead of showing forms with the wrong day', async () => {
  const client = fakeSupabase()
  client.fail({ table: 'profiles' })
  globalThis.__fakeSupabase = client
  await assert.rejects(getPageSession(), /profile/i)
  await assert.rejects(getDashboardData(client, USER), /profile/i)
  await assert.rejects(getHabitManagementData(client, USER), /profile/i)
})

test('an unreachable sign-in service is an error, not a signed-out user', async () => {
  globalThis.__fakeSupabase = fakeSupabase({}, { user: null, authError: { name: 'AuthRetryableFetchError', status: 0 } })
  await assert.rejects(getPageSession(), (error) => error.url === undefined)
  globalThis.__fakeSupabase = fakeSupabase({}, { user: null, authError: { name: 'AuthSessionMissingError', status: 400 } })
  await assert.rejects(getPageSession(), (error) => error.url === '/login')
})

// Every action whose saved values depend on the user's date, with input that is accepted when the profile loads.
const HABIT = own({ name: 'Read', active: true, cadence_type: 'daily', tracking_type: 'boolean', target_value: null, unit: null, schedule: {} })
const monday = () => {
  const day = new Date(`${TODAY}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return day.toISOString().slice(0, 10)
}
const DATED = [
  ['tasks/task-actions.ts', 'createTaskPageAction', { title: 'Pay rent', dueDate: TODAY }],
  ['tasks/task-actions.ts', 'updateTaskAction', { taskId: ID, title: 'Pay rent', dueDate: TODAY }, { tasks: [own({ status: 'todo' })] }],
  ['tasks/task-actions.ts', 'setTaskStatusAction', { taskId: ID, intent: 'complete' }, { tasks: [own({ status: 'todo', title: 'Run', due_at: null, recurrence: { every: 'daily' } })] }],
  ['dashboard/dashboard-actions.ts', 'completeTaskAction', { taskId: ID }, { tasks: [own({ status: 'todo', title: 'Run', due_at: null, recurrence: { every: 'daily' } })] }],
  ['habits/habit-actions.ts', 'createHabitAction', { name: 'Walk', pillar: 'physical', daysOfWeek: ['0', '1'] }],
  ['habits/habit-actions.ts', 'saveHabitCheckInAction', { habitId: ID }, { habits: [HABIT] }],
  ['habits/habit-actions.ts', 'archiveHabitAction', { habitId: ID }, { habits: [HABIT] }],
  ['goals/goal-actions.ts', 'addProgressAction', { goalId: ID, value: '5', date: TODAY }, { goals: [own({ target_value: null })] }],
  ['learning/learning-actions.ts', 'logSessionAction', { topic: 'SQL', sessionType: 'study', date: TODAY, time: '00:00', durationMinutes: '20' }],
  ['physical/physical-actions.ts', 'logRunAction', { date: '2026-01-05', distance: '5', duration: '30:00' }],
  ['physical/physical-actions.ts', 'logSleepAction', { date: '2026-01-05', hours: '7' }],
  ['planner/planner-actions.ts', 'planTaskAction', { taskId: ID, intent: 'plan', date: TODAY }, { tasks: [own({ status: 'todo', due_at: null })] }],
  ['planner/planner-actions.ts', 'saveDailyReviewAction', { date: TODAY, learned: 'x' }],
  ['reviews/review-actions.ts', 'saveWeeklyReviewAction', { week: monday(), wins: 'x' }],
  ['intellectual/intellectual-actions.ts', 'createBookAction', { title: 'Dune', status: 'reading' }],
  ['intellectual/intellectual-actions.ts', 'logReadingAction', { bookId: ID, pages: '10' }, { books: [own({ status: 'reading' })] }],
  ['communication/communication-actions.ts', 'logSpeakingAction', { date: '2026-01-05', minutes: '10' }],
  ['academic/academic-actions.ts', 'addAssessmentAction', { subjectId: ID, title: 'Quiz', score: '8', maxScore: '10' }, { subjects: [own({ name: 'Maths' })] }],
  ['professional/professional-actions.ts', 'logCodingAction', { date: '2026-01-05', minutes: '30' }],
  ['professional/professional-actions.ts', 'logShippedAction', { title: 'v1' }],
  ['professional/professional-actions.ts', 'logDsaAction', { problem: 'Two sum' }],
]
const writes = (client) => client.calls.filter((call) => call.operation !== 'select')
const copy = (tables = {}) => structuredClone(tables)

for (const [file, name, fields, tables] of DATED) {
  test(`${name}: a failed profile read saves nothing`, async () => {
    const action = (await load(`features/${file}`))[name]
    const client = fakeSupabase(copy(tables))
    client.fail({ table: 'profiles' })
    assert.match(await runAction(action, client, fields), /[?&]notice=save-failed/)
    assert.deepEqual(writes(client), [])

    const healthy = fakeSupabase(copy(tables))
    assert.doesNotMatch(await runAction(action, healthy, fields), /save-failed|invalid|not-found/)
    assert.ok(writes(healthy).length > 0, 'the same input is saved when the profile loads')
  })
}

test('a task without a due date is still saved when the profile cannot be read', async () => {
  const { createTaskPageAction } = await load('features/tasks/task-actions.ts')
  const client = fakeSupabase()
  client.fail({ table: 'profiles' })
  assert.match(await runAction(createTaskPageAction, client, { title: 'Someday' }), /notice=task-created/)
})

test('no action reads the timezone in its own way', () => {
  const features = new URL('../features/', import.meta.url)
  const actions = readdirSync(features, { recursive: true }).filter((file) => file.endsWith('-actions.ts'))
  assert.ok(actions.length > 10)
  for (const file of actions) {
    const source = readFileSync(new URL(file.replaceAll('\\', '/'), features), 'utf8')
    assert.doesNotMatch(source, /getPageSession|pillarSession|normalizeTimeZone|select\('timezone'\)/, `${file} must use actionSession and localClock`)
  }
})
