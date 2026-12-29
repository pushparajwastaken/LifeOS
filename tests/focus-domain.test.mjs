import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  FOCUS_DEFAULTS, FOCUS_KINDS, FOCUS_LIMITS, FOCUS_MODES, elapsedSeconds, finishInputSchema, focusSeconds, formatClock,
  phaseAt, startInputSchema, timerLabel,
} from '../features/focus/focus-domain.ts'
import { SESSION_LIMITS } from '../features/learning/learning-domain.ts'

const sql = readFileSync(new URL('../supabase/migrations/20261229100000_study_features.sql', import.meta.url), 'utf8').replace(/\s+/g, ' ')
const ID = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const range = (name) => new RegExp(`${name} check \\(\\w+ between (\\d+) and (\\d+)\\)`).exec(sql)?.slice(1).map(Number)
const choices = (name) => new RegExp(`${name} check \\(\\w+ in \\(([^)]*)\\)\\)`).exec(sql)?.[1].split(',').map((value) => value.trim().replaceAll("'", ''))

/**
 * Runs the body of the SQL function lifeos_focus_seconds as JavaScript. Only the few pieces it uses are translated,
 * so a changed formula either gives different numbers or fails to run; it cannot pass unnoticed.
 */
function sqlFocusSeconds() {
  const body = /function public\.lifeos_focus_seconds\(.*?as \$\$ (.*?) \$\$;/.exec(sql)?.[1]
  assert.ok(body, 'lifeos_focus_seconds not found in the migration')
  const [, condition, whenTrue, whenFalse] = /^select case when (.+?) then (.+?) else (.+?) end$/.exec(body)
  const js = (expression) => expression
    .replace('(p_elapsed / ((p_focus_minutes + p_break_minutes) * 60))', 'Math.trunc(p_elapsed / ((p_focus_minutes + p_break_minutes) * 60))') // integer division
    .replaceAll('least(', 'Math.min(')
  assert.match(js(whenTrue), /Math\.trunc/, 'the number of finished rounds must be a whole number')
  return new Function('p_mode', 'p_focus_minutes', 'p_break_minutes', 'p_elapsed', `return (${condition.replace(' = ', ' === ')}) ? ${js(whenTrue)} : ${js(whenFalse)}`)
}

test('focused seconds agree with the database function', () => {
  const fromSql = sqlFocusSeconds()
  assert.equal(fromSql('pomodoro', 25, 5, 1800 + 60), 1500 + 60)
  for (const mode of FOCUS_MODES) {
    for (const [focus, rest] of [[25, 5], [5, 1], [50, 10], [180, 60], [7, 13]]) {
      const round = (focus + rest) * 60
      for (const elapsed of [0, 1, 59, 60, focus * 60 - 1, focus * 60, focus * 60 + 1, round - 1, round, round + 1, 3 * round + 17, 86_400]) {
        assert.equal(focusSeconds(mode, focus, rest, elapsed), fromSql(mode, focus, rest, elapsed), `${mode} ${focus}/${rest} at ${elapsed}`)
      }
    }
  }
})

test('breaks are not focus', () => {
  assert.equal(focusSeconds('stopwatch', 25, 5, 1800), 1800)
  assert.equal(focusSeconds('pomodoro', 25, 5, 1500), 1500)
  assert.equal(focusSeconds('pomodoro', 25, 5, 1700), 1500)
  assert.equal(focusSeconds('pomodoro', 25, 5, 1801), 1501)
})

test('limits and choices match the database checks', () => {
  assert.deepEqual([FOCUS_LIMITS.minFocus, FOCUS_LIMITS.maxFocus], range('focus_timers_focus_check'))
  assert.deepEqual([FOCUS_LIMITS.minBreak, FOCUS_LIMITS.maxBreak], range('focus_timers_break_check'))
  assert.deepEqual([0, FOCUS_LIMITS.maxEarlier], range('focus_timers_earlier_check'))
  assert.deepEqual([...FOCUS_KINDS], choices('focus_timers_kind_check'))
  assert.deepEqual([...FOCUS_MODES], choices('focus_timers_mode_check'))
  assert.ok(sql.includes(`focus_timers_topic_check check (topic is null or (btrim(topic) <> '' and char_length(topic) <= ${FOCUS_LIMITS.topic}))`))
  assert.ok(sql.includes(`focus_minutes integer not null default ${FOCUS_DEFAULTS.focus},`))
  assert.ok(sql.includes(`break_minutes integer not null default ${FOCUS_DEFAULTS.break},`))
  assert.equal(FOCUS_LIMITS.maxMinutes, SESSION_LIMITS.maxMinutes)
})

test('elapsed time counts from the saved start, and stands still while paused', () => {
  const start = Date.parse('2026-12-29T10:00:00Z')
  const running = { elapsedSeconds: 100, runningSince: '2026-12-29T10:00:00Z' }
  assert.equal(elapsedSeconds(running, start + 65_900), 165)
  assert.equal(elapsedSeconds(running, start - 5_000), 100, 'a clock that is behind never takes time away')
  assert.equal(elapsedSeconds({ elapsedSeconds: 100, runningSince: null }, start + 65_900), 100)
})

test('a Pomodoro moves between focus and break by elapsed time', () => {
  const timer = { mode: 'pomodoro', focusMinutes: 25, breakMinutes: 5 }
  assert.deepEqual(phaseAt(timer, 0), { phase: 'focus', round: 1, secondsLeft: 1500 })
  assert.deepEqual(phaseAt(timer, 1499), { phase: 'focus', round: 1, secondsLeft: 1 })
  assert.deepEqual(phaseAt(timer, 1500), { phase: 'break', round: 1, secondsLeft: 300 })
  assert.deepEqual(phaseAt(timer, 1800), { phase: 'focus', round: 2, secondsLeft: 1500 })
  assert.equal(phaseAt({ ...timer, mode: 'stopwatch' }, 1500), null)
})

test('the clock shows hours only when there are some', () => {
  assert.deepEqual([0, 59, 60, 3599, 3600, 36_061].map(formatClock), ['0:00', '0:59', '1:00', '59:59', '1:00:00', '10:01:01'])
})

test('a timer is named after what it is for', () => {
  assert.equal(timerLabel({ kind: 'study', topic: null, linkName: 'Maths' }), 'Maths')
  assert.equal(timerLabel({ kind: 'study', topic: 'Integrals', linkName: 'Maths' }), 'Maths · Integrals')
  assert.equal(timerLabel({ kind: 'study', topic: 'Integrals', linkName: null }), 'Integrals')
  assert.equal(timerLabel({ kind: 'study', topic: null, linkName: null }), 'Study')
  assert.equal(timerLabel({ kind: 'work', topic: null, linkName: null }), 'Work')
})

const start = (values) => startInputSchema.safeParse({ kind: 'study', subjectId: '', questId: '', projectId: '', topic: '', sessionType: '', mode: 'stopwatch', focusMinutes: '', breakMinutes: '', earlierMinutes: '', ...values })

test('a study timer needs a subject, a quest or a topic', () => {
  assert.equal(start({}).success, false)
  assert.equal(start({ topic: '   ' }).success, false)
  for (const values of [{ subjectId: ID }, { questId: ID }, { topic: 'Integrals' }]) assert.equal(start(values).success, true)
})

test('a work timer needs a project', () => {
  assert.equal(start({ kind: 'work', topic: 'Bug' }).success, false)
  assert.equal(start({ kind: 'work', projectId: ID }).success, true)
})

test('links of the other kind are dropped, as the database refuses a mix', () => {
  const study = start({ subjectId: ID, projectId: OTHER }).data
  assert.deepEqual([study.subjectId, study.projectId], [ID, null])
  const work = start({ kind: 'work', subjectId: ID, questId: ID, projectId: OTHER }).data
  assert.deepEqual([work.subjectId, work.questId, work.projectId], [null, null, OTHER])
})

test('empty settings fall back to a 25/5 study timer that starts now', () => {
  const { data } = start({ topic: ' Integrals ' })
  assert.deepEqual(data, { kind: 'study', subjectId: null, questId: null, projectId: null, topic: 'Integrals', sessionType: 'study', mode: 'stopwatch', focusMinutes: 25, breakMinutes: 5, earlierMinutes: 0 })
})

test('settings outside the limits are refused', () => {
  const ok = (values) => start({ topic: 'x', mode: 'pomodoro', ...values }).success
  for (const values of [{ focusMinutes: '5' }, { focusMinutes: '180' }, { breakMinutes: '1' }, { breakMinutes: '60' }, { earlierMinutes: '720' }, { topic: 'x'.repeat(160) }]) assert.equal(ok(values), true, JSON.stringify(values))
  for (const values of [
    { focusMinutes: '4' }, { focusMinutes: '181' }, { focusMinutes: '25.5' }, { focusMinutes: 'abc' }, { breakMinutes: '0' }, { breakMinutes: '61' },
    { earlierMinutes: '-1' }, { earlierMinutes: '721' }, { topic: 'x'.repeat(161) }, { mode: 'other' }, { kind: 'other' }, { sessionType: 'nap' }, { subjectId: 'nope' },
  ]) assert.equal(ok(values), false, JSON.stringify(values))
})

test('finishing accepts a whole number of minutes, or none', () => {
  assert.deepEqual(finishInputSchema.parse({ timerId: ID }), { timerId: ID, minutes: null })
  assert.deepEqual(finishInputSchema.parse({ timerId: ID, minutes: 90 }), { timerId: ID, minutes: 90 })
  for (const bad of [{ timerId: 'x' }, { timerId: ID, minutes: 0 }, { timerId: ID, minutes: 1441 }, { timerId: ID, minutes: 1.5 }, { timerId: ID, minutes: '90' }, null]) assert.equal(finishInputSchema.safeParse(bad).success, false)
})
