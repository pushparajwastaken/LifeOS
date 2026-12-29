import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { startFocusAction, loadFocusAction, setFocusRunningAction, finishFocusAction, discardFocusAction } = await load('features/focus/focus-actions.ts')
const { getFocusStartData, readFocusTimer } = await load('features/focus/focus-service.ts')

const id = (digit) => `${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`
const [TIMER, SUBJECT, QUEST, PROJECT, THEIRS] = ['1', '2', '3', '4', '5'].map(id)

const timerRow = (values = {}) => ({
  id: TIMER, user_id: 'user-1', kind: 'study', subject_id: SUBJECT, quest_id: null, project_id: null, topic: null, session_type: 'study',
  mode: 'stopwatch', focus_minutes: 25, break_minutes: 5, earlier_minutes: 0, started_at: '2026-12-29T10:00:00Z', running_since: '2026-12-29T10:00:00Z', elapsed_seconds: 0, ...values,
})

const workspace = (timers = [], options) => fakeSupabase({
  focus_timers: timers,
  subjects: [{ id: SUBJECT, user_id: 'user-1', name: 'Maths' }, { id: THEIRS, user_id: 'user-2', name: 'Secret subject' }],
  side_quests: [{ id: QUEST, user_id: 'user-1', title: 'Learn piano' }, { id: THEIRS, user_id: 'user-2', title: 'Secret quest' }],
  projects: [{ id: PROJECT, user_id: 'user-1', name: 'Website', status: 'active' }, { id: THEIRS, user_id: 'user-2', name: 'Secret project', status: 'active' }],
}, options)

const rpcCalls = (db) => db.calls.filter((call) => call.operation === 'rpc')

/** Calls an action that answers in place instead of redirecting. */
const call = (action, db, input) => {
  globalThis.__fakeSupabase = db
  return action(input)
}

const FORM = { kind: 'study', subjectId: SUBJECT, mode: 'stopwatch' }

test('starting passes the checked settings to the database', async () => {
  const db = workspace()
  db.functions.lifeos_focus_start = () => TIMER
  assert.equal(await runAction(startFocusAction, db, { ...FORM, topic: ' Integrals ', sessionType: 'practice', mode: 'pomodoro', focusMinutes: '50', breakMinutes: '10', earlierMinutes: '15' }), '/learning?notice=focus-started')
  assert.deepEqual(rpcCalls(db).map(({ name, values }) => [name, values]), [['lifeos_focus_start', {
    p_kind: 'study', p_subject_id: SUBJECT, p_quest_id: null, p_project_id: null, p_topic: 'Integrals', p_session_type: 'practice',
    p_mode: 'pomodoro', p_focus_minutes: 50, p_break_minutes: 10, p_earlier_minutes: 15,
  }]])
})

test('a second timer is not started', async () => {
  const db = workspace([timerRow()])
  db.functions.lifeos_focus_start = () => null
  assert.equal(await runAction(startFocusAction, db, FORM), '/learning?notice=focus-already-running')
})

test('settings that are not valid never reach the database', async () => {
  const db = workspace()
  assert.equal(await runAction(startFocusAction, db, { kind: 'study', mode: 'stopwatch' }), '/learning?notice=focus-invalid')
  assert.equal(await runAction(startFocusAction, db, { ...FORM, mode: 'pomodoro', focusMinutes: '500' }), '/learning?notice=focus-invalid')
  assert.equal(rpcCalls(db).length, 0)
})

test("a timer cannot be started for someone else's subject, quest or project", async () => {
  for (const fields of [{ kind: 'study', subjectId: THEIRS }, { kind: 'study', questId: THEIRS }, { kind: 'work', projectId: THEIRS }]) {
    const db = workspace()
    assert.equal(await runAction(startFocusAction, db, { mode: 'stopwatch', ...fields }), '/learning?notice=record-not-found', JSON.stringify(fields))
    assert.equal(rpcCalls(db).length, 0)
  }
})

test('a work timer and a quest timer start for the owner', async () => {
  for (const fields of [{ kind: 'study', questId: QUEST }, { kind: 'work', projectId: PROJECT }]) {
    const db = workspace()
    db.functions.lifeos_focus_start = () => TIMER
    assert.equal(await runAction(startFocusAction, db, { mode: 'stopwatch', ...fields }), '/learning?notice=focus-started')
  }
})

test('a failed start says so', async () => {
  const db = workspace()
  db.fail({ operation: 'rpc' })
  assert.equal(await runAction(startFocusAction, db, FORM), '/learning?notice=save-failed')
})

test('reading gives only your own timer, with the name of what it is for', async () => {
  const before = Date.now()
  const mine = await readFocusTimer(workspace([timerRow({ topic: 'Integrals' }), timerRow({ id: THEIRS, user_id: 'user-2' })]), 'user-1')
  assert.deepEqual(mine.timer, {
    id: TIMER, kind: 'study', topic: 'Integrals', linkName: 'Maths', sessionType: 'study', mode: 'stopwatch',
    focusMinutes: 25, breakMinutes: 5, earlierMinutes: 0, runningSince: '2026-12-29T10:00:00Z', elapsedSeconds: 0,
  })
  assert.ok(mine.at >= before && mine.at <= Date.now(), 'the server time of the reading')
  assert.equal((await readFocusTimer(workspace([timerRow({ subject_id: null, quest_id: QUEST })]), 'user-1')).timer.linkName, 'Learn piano')
  assert.equal((await readFocusTimer(workspace([timerRow({ kind: 'work', subject_id: null, project_id: PROJECT })]), 'user-1')).timer.linkName, 'Website')
  assert.equal((await readFocusTimer(workspace([timerRow({ id: THEIRS, user_id: 'user-2' })]), 'user-1')).timer, null)
})

test('a failed read is told apart from no timer, and a missing name does not hide the timer', async () => {
  const broken = workspace([timerRow()])
  broken.fail({ table: 'focus_timers' })
  assert.equal(await readFocusTimer(broken, 'user-1'), null)
  assert.equal(await call(loadFocusAction, broken), null)
  const nameless = workspace([timerRow()])
  nameless.fail({ table: 'subjects' })
  assert.deepEqual([(await readFocusTimer(nameless, 'user-1')).timer.id, (await readFocusTimer(nameless, 'user-1')).timer.linkName], [TIMER, null])
})

test('the start form offers your own open projects', async () => {
  const db = workspace()
  db.tables.projects.push({ id: QUEST, user_id: 'user-1', name: 'Old', status: 'archived' })
  assert.deepEqual((await getFocusStartData(db, 'user-1')).projects, [{ id: PROJECT, name: 'Website' }])
  db.fail({ table: 'projects' })
  const failed = await getFocusStartData(db, 'user-1')
  assert.deepEqual([failed.projects, failed.projectsFailed, failed.snapshot.timer], [[], true, null])
})

test('pausing answers with the timer as it is now', async () => {
  const db = workspace([timerRow()])
  db.functions.lifeos_focus_set_running = ({ p_running }) => {
    Object.assign(db.tables.focus_timers[0], { running_since: p_running ? '2026-12-29T10:05:00Z' : null, elapsed_seconds: 90 })
    return true
  }
  const paused = await call(setFocusRunningAction, db, { timerId: TIMER, running: false })
  assert.deepEqual([paused.status, paused.snapshot.timer.runningSince, paused.snapshot.timer.elapsedSeconds], ['updated', null, 90])
  assert.deepEqual(rpcCalls(db)[0].values, { p_timer_id: TIMER, p_running: false })
})

test('pausing a timer that another device paused or ended is not an error to repeat', async () => {
  const already = workspace([timerRow({ running_since: null })])
  already.functions.lifeos_focus_set_running = () => false
  assert.equal((await call(setFocusRunningAction, already, { timerId: TIMER, running: false })).status, 'updated')
  const gone = workspace()
  gone.functions.lifeos_focus_set_running = () => false
  const reply = await call(setFocusRunningAction, gone, { timerId: TIMER, running: false })
  assert.deepEqual([reply.status, reply.snapshot.timer], ['missing', null])
  assert.match(reply.text, /already ended/)
})

const finishWith = (result, timers = [timerRow()]) => {
  const db = workspace(timers)
  db.functions.lifeos_focus_finish = () => {
    if (result.status === 'saved') db.tables.focus_timers = []
    return result
  }
  return db
}

test('stopping saves once and leaves no timer', async () => {
  const db = finishWith({ status: 'saved', minutes: 42, session_id: QUEST })
  const reply = await call(finishFocusAction, db, { timerId: TIMER })
  assert.deepEqual([reply.status, reply.minutes, reply.snapshot.timer], ['saved', 42, null])
  assert.deepEqual(rpcCalls(db).map(({ values }) => values), [{ p_timer_id: TIMER, p_minutes: null, p_notes: null }])
})

test('stopping a timer that another device ended saves nothing', async () => {
  const reply = await call(finishFocusAction, finishWith({ status: 'missing' }, []), { timerId: TIMER })
  assert.deepEqual([reply.status, reply.minutes, reply.snapshot.timer], ['missing', null, null])
})

test('a very short or very long timer is kept until the user decides', async () => {
  const short = await call(finishFocusAction, finishWith({ status: 'too_short', minutes: 0 }), { timerId: TIMER })
  assert.deepEqual([short.status, short.snapshot.timer.id], ['too_short', TIMER])
  const db = finishWith({ status: 'confirm_length', minutes: 312 })
  const long = await call(finishFocusAction, db, { timerId: TIMER })
  assert.deepEqual([long.status, long.minutes, long.snapshot.timer.id], ['confirm_length', 312, TIMER])
  await call(finishFocusAction, db, { timerId: TIMER, minutes: 90 })
  assert.equal(rpcCalls(db)[1].values.p_minutes, 90)
})

test('a failed stop says the time is safe', async () => {
  const db = finishWith({ status: 'saved', minutes: 42 })
  db.fail({ operation: 'rpc' })
  const reply = await call(finishFocusAction, db, { timerId: TIMER })
  assert.equal(reply.status, 'failed')
  assert.match(reply.text, /time is safe/)
  assert.equal(db.tables.focus_timers.length, 1)
})

test('a stop that lost its connection to the database is reported as uncertain', async () => {
  const db = finishWith({ status: 'saved', minutes: 42 })
  db.rpc = async () => ({ data: null, error: { message: 'fetch failed', code: '' } })
  const reply = await call(finishFocusAction, db, { timerId: TIMER })
  assert.equal(reply.status, 'unknown')
  assert.match(reply.text, /time is safe/)
})

test('an answer the app does not know counts as a failure, never as saved', async () => {
  assert.equal((await call(finishFocusAction, finishWith({ status: 'surprise' }), { timerId: TIMER })).status, 'failed')
  assert.equal((await call(finishFocusAction, finishWith({}), { timerId: TIMER })).status, 'failed')
})

test('discarding removes the timer, once', async () => {
  const db = workspace([timerRow()])
  db.functions.lifeos_focus_discard = () => {
    const had = db.tables.focus_timers.length > 0
    db.tables.focus_timers = []
    return had
  }
  const first = await call(discardFocusAction, db, { timerId: TIMER })
  assert.deepEqual([first.status, first.snapshot.timer], ['discarded', null])
  assert.equal((await call(discardFocusAction, db, { timerId: TIMER })).status, 'missing')
})

test('without a valid id or a session, nothing is called', async () => {
  for (const action of [setFocusRunningAction, finishFocusAction, discardFocusAction]) {
    const db = workspace([timerRow()])
    assert.equal((await call(action, db, { timerId: 'x', running: true })).status, 'failed')
    const signedOut = workspace([timerRow()], { user: null })
    const reply = await call(action, signedOut, { timerId: TIMER, running: true })
    assert.equal(reply.status, 'failed')
    assert.match(reply.text, /signed out/)
    assert.equal(rpcCalls(db).length + rpcCalls(signedOut).length, 0)
  }
  assert.equal(await call(loadFocusAction, workspace([timerRow()], { user: null })), null)
})
