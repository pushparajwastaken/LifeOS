import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { isFirstVisit, nextSuggestion } = await load('features/today/suggestion-domain.ts')
const { getSuggestion, hasAnyRecords } = await load('features/today/today-service.ts')
const { addFirstItemAction, dismissSuggestionAction, finishWelcomeAction } = await load('features/today/welcome-actions.ts')
const { getAddContextAction } = await load('features/add/add-actions.ts')
const { readAdd } = await load('features/add/add-domain.ts')
const { readPreferences } = await load('features/settings/preferences-domain.ts')
const { readAfterSettling } = await load('features/settings/components/device-timezone-store.ts')
const { getLocalDateKey } = await load('features/habits/habit-domain.ts')

const USER = 'user-1'
const NEW = { layout: 'students', dismissed: [], welcomed: false }
const account = (preferences = { layout: 'students' }, tables = {}) => fakeSupabase({ profiles: [{ id: USER, timezone: 'Asia/Kolkata', preferences, updated_at: 'first' }], ...tables })
const stored = (client) => client.tables.profiles[0].preferences
const doneTask = { id: 'a', user_id: USER, title: 'a', status: 'done' }
const essay = { kind: 'todo', title: 'Biology essay', date: null, subjectId: null }

test('the first visit is a new account in the simpler layout with nothing in it', () => {
  assert.equal(isFirstVisit({ preferences: NEW, hasRecords: false }), true)
  assert.equal(isFirstVisit({ preferences: NEW, hasRecords: true }), false)
  assert.equal(isFirstVisit({ preferences: { ...NEW, welcomed: true }, hasRecords: false }), false)
  assert.equal(isFirstVisit({ preferences: { ...NEW, layout: 'classic' }, hasRecords: false }), false)
})

test('one record of any kind counts, but not someone else’s', async () => {
  assert.equal(await hasAnyRecords(account(), USER), false)
  for (const table of ['tasks', 'habits', 'exams', 'knowledge_notes', 'subjects']) {
    assert.equal(await hasAnyRecords(account({}, { [table]: [{ id: 'a', user_id: USER }] }), USER), true, table)
    assert.equal(await hasAnyRecords(account({}, { [table]: [{ id: 'a', user_id: 'user-2' }] }), USER), false, table)
  }
})

test('a failed read never shows the first visit to someone who may have records', async () => {
  const client = account()
  client.fail({ table: 'tasks' })
  assert.equal(await hasAnyRecords(client, USER), true)
})

test('skipping is remembered and keeps the other choices', async () => {
  const client = account({ layout: 'students', dismissed: ['x'], future: 1 })
  assert.equal(await runAction(finishWelcomeAction, client, {}), '/')
  assert.deepEqual(stored(client), { layout: 'students', dismissed: ['x'], future: 1, welcomed: true })
  client.fail({ table: 'profiles', operation: 'update' })
  assert.match(await runAction(finishWelcomeAction, client, {}), /notice=save-failed/)
})

test('adding the first thing ends the first visit; a refused one does not', async () => {
  const client = account()
  globalThis.__fakeSupabase = client
  assert.equal((await addFirstItemAction({ ...essay, kind: 'exam' })).ok, false)
  assert.notEqual(stored(client).welcomed, true)
  assert.equal((await addFirstItemAction(essay)).ok, true)
  assert.equal(client.tables.tasks[0].title, 'Biology essay')
  assert.equal(stored(client).welcomed, true)
})

test('what was added counts even when the first visit could not be marked as over', async () => {
  const client = account()
  client.fail({ table: 'profiles', operation: 'update' })
  globalThis.__fakeSupabase = client
  assert.equal((await addFirstItemAction(essay)).ok, true)
})

test('“friday” is the student’s Friday, however long the device’s zone takes to save', async () => {
  const client = account()
  client.tables.profiles[0].timezone = 'UTC'
  globalThis.__fakeSupabase = client
  const slow = () => new Promise((resolve) => setTimeout(() => { client.tables.profiles[0].timezone = 'Asia/Kolkata'; resolve() }, 30))
  const context = await readAfterSettling('a@lifeos.test', getAddContextAction, slow)
  assert.equal(context.timeZone, 'Asia/Kolkata')
  // Thursday evening in UTC is already Friday in India.
  const evening = new Date('2026-12-31T20:00:00Z')
  const dateIn = (zone) => readAdd('Biology essay tomorrow', getLocalDateKey(evening, zone), []).date
  assert.deepEqual([dateIn(context.timeZone), dateIn('UTC')], ['2027-01-02', '2027-01-01'])
})

test('a daily habit is suggested after the first finished to-do, to someone without habits', () => {
  assert.equal(nextSuggestion({ dismissed: [], doneTasks: 1, habits: 0 }), 'daily-habit')
  assert.equal(nextSuggestion({ dismissed: [], doneTasks: 0, habits: 0 }), null)
  assert.equal(nextSuggestion({ dismissed: [], doneTasks: 3, habits: 1 }), null)
  assert.equal(nextSuggestion({ dismissed: ['daily-habit'], doneTasks: 3, habits: 0 }), null)
})

test('the suggestion reads the user’s own records, counts stopped habits and stays away after a failed read', async () => {
  const suggest = (tables, dismissed = []) => getSuggestion(account({}, tables), USER, dismissed)
  assert.equal(await suggest({ tasks: [doneTask] }), 'daily-habit')
  assert.equal(await suggest({ tasks: [{ ...doneTask, user_id: 'user-2' }] }), null)
  assert.equal(await suggest({ tasks: [{ ...doneTask, status: 'todo' }] }), null)
  assert.equal(await suggest({ tasks: [doneTask], habits: [{ id: 'h', user_id: USER, active: false }] }), null)
  assert.equal(await suggest({ tasks: [doneTask] }, ['daily-habit']), null)
  for (const table of ['tasks', 'habits']) {
    const client = account({}, { tasks: [doneTask] })
    client.fail({ table })
    assert.equal(await getSuggestion(client, USER, []), null, table)
  }
})

test('“No thanks” is kept on the profile, so it holds on every device', async () => {
  const client = account({ layout: 'students', dismissed: ['older'] })
  assert.equal(await runAction(dismissSuggestionAction, client, { id: 'daily-habit' }), '/')
  await runAction(dismissSuggestionAction, client, { id: 'daily-habit' })
  assert.deepEqual(readPreferences(stored(client)).dismissed, ['older', 'daily-habit'])
  assert.match(await runAction(dismissSuggestionAction, client, { id: 'other' }), /notice=save-failed/)
  client.fail({ table: 'profiles', operation: 'update' })
  assert.match(await runAction(dismissSuggestionAction, client, { id: 'daily-habit' }), /notice=save-failed/)
})
