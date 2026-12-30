// What a subject's page shows: its to-dos, exams, notes and study time.
import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getSubjectDetail } = await load('features/academic/academic-service.ts')

const MATHS = '22222222-2222-4222-8222-222222222222'
const BIOLOGY = '33333333-3333-4333-8333-333333333333'
const NOW = new Date('2026-12-30T06:00:00Z') // a Wednesday
const mine = (row) => ({ user_id: 'user-1', subject_id: MATHS, ...row })
const task = (id, extra) => mine({ id, title: id, status: 'todo', priority: 'medium', due_at: null, created_at: '2026-12-01T00:00:00Z', ...extra })
const session = (id, started_at, duration_minutes, extra) => mine({ id, topic: id, started_at, duration_minutes, ...extra })
const setup = (tables) => fakeSupabase({ subjects: [{ id: MATHS, user_id: 'user-1', name: 'Maths', color: 'sage', created_at: '2026-12-01T00:00:00Z' }], ...tables })
const detail = (client, timeZone = 'UTC') => getSubjectDetail(client, 'user-1', MATHS, timeZone, NOW)
const ids = (rows) => rows.map(({ id }) => id)

test("only this subject's and this user's rows are shown", async () => {
  const others = (make) => [make({ id: 'other subject', subject_id: BIOLOGY }), make({ id: 'no subject', subject_id: null }), make({ id: 'other user', user_id: 'user-2' })]
  const data = await detail(setup({
    tasks: [task('own'), ...others((extra) => ({ ...task('x'), ...extra }))],
    exams: [mine({ id: 'own', title: 'Final', exam_date: '2027-01-10', exam_time: null }), ...others((extra) => mine({ title: 'x', exam_date: '2027-01-10', exam_time: null, ...extra }))],
    knowledge_notes: [mine({ id: 'own', title: 'Note', updated_at: '2026-12-02T00:00:00Z' }), ...others((extra) => mine({ title: 'x', updated_at: '2026-12-02T00:00:00Z', ...extra }))],
    active_learning_sessions: [session('own', '2026-12-29T10:00:00Z', 30), ...others((extra) => ({ ...session('x', '2026-12-29T10:00:00Z', 30), ...extra }))],
  }))
  for (const rows of [data.tasks, data.exams, data.notes, data.study.sessions]) assert.deepEqual(ids(rows), ['own'])
  assert.equal(data.noteCount, 1)
  assert.equal(data.study.minutesTotal, 30)
  assert.equal(data.hasLoadError, false)
})

test('to-dos are the open ones, most urgent first, as on Home', async () => {
  const data = await detail(setup({
    tasks: [
      task('someday'), task('done', { status: 'done' }), task('cancelled', { status: 'cancelled' }),
      task('today', { due_at: '2026-12-30T20:00:00Z' }), task('overdue', { due_at: '2026-12-29T20:00:00Z', status: 'in_progress' }), task('important', { priority: 'high' }),
    ],
  }))
  assert.deepEqual(ids(data.tasks), ['overdue', 'today', 'important', 'someday'])
})

test('exams are the upcoming ones, soonest first', async () => {
  const exam = (id, exam_date) => mine({ id, title: id, exam_date, exam_time: null })
  const data = await detail(setup({ exams: [exam('later', '2027-02-01'), exam('past', '2026-12-29'), exam('next', '2027-01-04')] }))
  assert.deepEqual(ids(data.exams), ['next', 'later'])
})

test('the newest 20 notes are listed, with the number of all of them', async () => {
  const notes = Array.from({ length: 25 }, (_, index) => mine({ id: `note ${index}`, title: 'x', updated_at: new Date(Date.UTC(2026, 11, 1 + index)).toISOString() }))
  const data = await detail(setup({ knowledge_notes: notes }))
  assert.equal(data.notes.length, 20)
  assert.equal(data.notes[0].id, 'note 24')
  assert.equal(data.noteCount, 25)
})

test("this week starts on Monday in the user's timezone", async () => {
  // Sunday 20:00 UTC is already Monday 01:30 in Kolkata.
  const sessions = () => ({ active_learning_sessions: [session('sunday evening', '2026-12-27T20:00:00Z', 40), session('tuesday', '2026-12-29T10:00:00Z', 25), session('november', '2026-11-10T10:00:00Z', 60)] })
  const utc = await detail(setup(sessions()))
  assert.deepEqual([utc.study.minutesThisWeek, utc.study.minutesTotal], [25, 125])
  const kolkata = await detail(setup(sessions()), 'Asia/Kolkata')
  assert.deepEqual([kolkata.study.minutesThisWeek, kolkata.study.minutesTotal], [65, 125])
  assert.deepEqual(ids(kolkata.study.sessions), ['tuesday', 'sunday evening', 'november'])
})

test('all study time counts, and the newest 10 sessions are listed', async () => {
  const data = await detail(setup({ active_learning_sessions: Array.from({ length: 12 }, (_, index) => session(`s${index}`, new Date(Date.UTC(2026, 10, 1 + index)).toISOString(), 10)) }))
  assert.equal(data.study.sessions.length, 10)
  assert.equal(data.study.sessions[0].id, 's11')
  assert.equal(data.study.minutesTotal, 120)
})

test('a part that cannot be read is reported', async () => {
  for (const table of ['tasks', 'exams', 'knowledge_notes', 'active_learning_sessions']) {
    const client = setup()
    client.fail({ table })
    assert.equal((await detail(client)).hasLoadError, true, table)
  }
})
