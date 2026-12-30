import assert from 'node:assert/strict'
import test from 'node:test'
import { NO_FOCUS, answered, begin, dismiss, receive, settle } from '../features/focus/focus-control.ts'

const timer = (values = {}) => ({
  id: 'timer-1', kind: 'study', topic: null, linkName: 'Maths', sessionType: 'study', mode: 'stopwatch',
  focusMinutes: 25, breakMinutes: 5, earlierMinutes: 0, runningSince: '2026-12-29T10:00:00Z', elapsedSeconds: 0, ...values,
})
const running = receive(NO_FOCUS, { timer: timer(), at: 1_000 }, 400)
const reply = (values) => ({ status: 'updated', text: '', minutes: null, snapshot: null, ...values })

test('a reading sets the timer and corrects for the clock of this device', () => {
  assert.equal(running.timer.id, 'timer-1')
  assert.equal(running.clockOffset, 600)
})

test('an older reading never brings back a timer that has ended', () => {
  const stopped = settle(begin(running, 'finish'), 'finish', reply({ status: 'saved', minutes: 5, snapshot: { timer: null, at: 5_000 } }), 4_400)
  assert.equal(stopped.timer, null)
  assert.equal(receive(stopped, { timer: timer(), at: 3_000 }, 4_500), stopped)
})

test('saving leaves a message that says where the time went', () => {
  const saved = settle(begin(running, 'finish'), 'finish', reply({ status: 'saved', text: 'Session saved.', minutes: 42, snapshot: { timer: null, at: 5_000 } }), 0)
  assert.deepEqual([saved.timer, saved.busy, saved.step], [null, null, { type: 'message', tone: 'info', text: 'Session saved.', saved: { kind: 'study', minutes: 42 } }])
  assert.equal(dismiss(saved).step, null)
})

test('saving is remembered even when the follow-up reading failed', () => {
  assert.equal(settle(begin(running, 'finish'), 'finish', reply({ status: 'saved', minutes: 42 }), 0).timer, null)
  assert.equal(settle(begin(running, 'discard'), 'discard', reply({ status: 'discarded' }), 0).timer, null)
  assert.equal(settle(begin(running, 'finish'), 'finish', reply({ status: 'missing' }), 0).timer, null)
})

test('a failed stop keeps the timer and remembers what to send again', () => {
  const failed = settle(begin(running, 'finish'), 'finish', reply({ status: 'failed', text: 'Your time is safe.' }), 0, 90)
  assert.equal(failed.timer.id, 'timer-1')
  assert.deepEqual(failed.step, { type: 'retry', text: 'Your time is safe.', minutes: 90, unsure: false })
})

test('no answer to a stop keeps the timer, and a later "already ended" is explained', () => {
  const lost = settle(begin(running, 'finish'), 'finish', undefined, 0)
  assert.equal(lost.timer.id, 'timer-1')
  assert.deepEqual([lost.step.type, lost.step.unsure], ['retry', true])
  const again = settle(begin(lost, 'finish'), 'finish', reply({ status: 'missing', text: 'That timer has already ended.', snapshot: { timer: null, at: 9_000 } }), 0)
  assert.match(again.step.text, /probably saved/)
  const plain = settle(begin(running, 'finish'), 'finish', reply({ status: 'missing', text: 'That timer has already ended.', snapshot: { timer: null, at: 9_000 } }), 0)
  assert.equal(plain.step.text, 'That timer has already ended.')
})

test('a stop that lost the database is uncertain too', () => {
  const lost = settle(begin(running, 'finish'), 'finish', reply({ status: 'unknown', text: 'No answer.' }), 0)
  assert.deepEqual([lost.timer.id, lost.step], ['timer-1', { type: 'retry', text: 'No answer.', minutes: null, unsure: true }])
})

test('an uncertain stop stays uncertain when the retry is refused', () => {
  const lost = settle(begin(running, 'finish'), 'finish', undefined, 0)
  assert.equal(settle(begin(lost, 'finish'), 'finish', reply({ status: 'failed', text: 'x' }), 0).step.unsure, true)
})

test('short and long timers ask before anything is saved', () => {
  const short = settle(begin(running, 'finish'), 'finish', reply({ status: 'too_short', text: 'Under a minute.', minutes: 0 }), 0)
  assert.deepEqual([short.timer.id, short.step], ['timer-1', { type: 'too-short', text: 'Under a minute.' }])
  const long = settle(begin(running, 'finish'), 'finish', reply({ status: 'confirm_length', text: 'Over four hours.', minutes: 312 }), 0)
  assert.deepEqual([long.timer.id, long.step], ['timer-1', { type: 'confirm-length', text: 'Over four hours.', max: 312 }])
})

const QUESTION = { sessionId: 'session-1', subjects: [], guess: { id: null, name: 'Biology' } }

test('the subject question stays until it is answered, skipped or a new timer starts', () => {
  const asked = settle(begin(running, 'finish'), 'finish', reply({ status: 'saved', minutes: 12, question: QUESTION, snapshot: { timer: null, at: 5_000 } }), 0)
  assert.deepEqual([asked.timer, asked.step], [null, { type: 'subject', minutes: 12, timerId: 'timer-1', question: QUESTION }])
  assert.equal(receive(asked, { timer: null, at: 6_000 }, 0).step.type, 'subject')
  assert.equal(receive(asked, { timer: timer({ id: 'timer-2' }), at: 6_000 }, 0).step, null)
  assert.deepEqual(answered(asked, 'session-1', 'Saved to Biology.').step, { type: 'message', tone: 'info', text: 'Saved to Biology.' })
  assert.equal(answered(asked, 'session-2', 'x'), asked, 'a late answer to another question changes nothing')
  assert.equal(dismiss(asked).step, null)
})

test('starting shows the timer, or why there is none', () => {
  const start = (answer) => settle(begin(NO_FOCUS, 'start'), 'start', answer, 0)
  const started = start(reply({ status: 'started', text: 'Timer started.', snapshot: { timer: timer(), at: 5_000 } }))
  assert.deepEqual([started.timer.id, started.step, started.busy], ['timer-1', null, null])
  assert.equal(start(reply({ status: 'started', text: 'Timer started.' })).step.text, 'Timer started.')
  const other = start(reply({ status: 'already_running', text: 'A timer is already running.', snapshot: { timer: timer(), at: 5_000 } }))
  assert.deepEqual([other.timer.id, other.step.tone], ['timer-1', 'error'])
  assert.match(start(undefined).step.text, /may not have started/)
})

test('a failed pause keeps the timer and says so', () => {
  for (const answer of [undefined, reply({ status: 'failed', text: 'Not saved.' })]) {
    const failed = settle(begin(running, 'running'), 'running', answer, 0)
    assert.deepEqual([failed.timer.id, failed.busy, failed.step.type, failed.step.tone], ['timer-1', null, 'message', 'error'])
  }
})

test('a question about one timer does not stay for the next', () => {
  const long = settle(begin(running, 'finish'), 'finish', reply({ status: 'confirm_length', minutes: 312 }), 0)
  assert.equal(receive(long, { timer: timer(), at: 2_000 }, 0).step.type, 'confirm-length', 'the same timer keeps its question')
  assert.equal(receive(long, { timer: timer({ id: 'timer-2' }), at: 2_000 }, 0).step, null)
  assert.equal(receive(long, { timer: null, at: 2_000 }, 0).step, null)
  const saved = settle(begin(running, 'finish'), 'finish', reply({ status: 'saved', snapshot: { timer: null, at: 5_000 } }), 0)
  assert.equal(receive(saved, { timer: null, at: 6_000 }, 0).step.type, 'message', 'the result stays until it is closed')
  assert.equal(receive(saved, { timer: timer({ id: 'timer-2' }), at: 6_000 }, 0).step, null)
})
