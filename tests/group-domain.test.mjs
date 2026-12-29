import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  BOARD_PERIODS,
  GROUP_LIMITS,
  formatFocus,
  groupNameSchema,
  inviteDaysSchema,
  invitePath,
  memberStatus,
  parseBoardPeriod,
} from '../features/groups/group-domain.ts'

const sql = readFileSync(new URL('../supabase/migrations/20261229110000_sharing_and_rankings.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const between = (start, end) => {
  const from = sql.indexOf(start)
  assert.ok(from >= 0, `the migration has no "${start}"`)
  return sql.slice(from, sql.indexOf(end, from))
}
const accepts = (name) => groupNameSchema.safeParse(name).success

test('limits match the database', () => {
  const [, min, max] = /char_length\(name\) between (\d+) and (\d+)/.exec(between('create table public.study_groups', ');'))
  assert.equal(Number(min), 1)
  assert.equal(GROUP_LIMITS.name, Number(max))
  const join = between('create function public.lifeos_group_join', '$$;')
  assert.equal(GROUP_LIMITS.groups, Number(/user_id = caller\) >= (\d+)/.exec(join)[1]))
  assert.equal(GROUP_LIMITS.members, Number(/group_id = target\) >= (\d+)/.exec(join)[1]))
  assert.equal(GROUP_LIMITS.inviteDays, Number(/p_days not between 1 and (\d+)/.exec(sql)[1]))
  const periods = /p_period not in \(([^)]*)\)/.exec(sql)[1].split(',').map((value) => value.trim().replaceAll("'", ''))
  assert.deepEqual([...BOARD_PERIODS], periods)
})

test('a group name refuses every character the database refuses', () => {
  const check = between('constraint study_groups_name_visible_check', ');')
  const [, hidden] = /name !~ '\[\[:cntrl:\]([^']*)\]'/.exec(check)
  const [, blank] = /name ~ '\[\^\\s([^']*)\]'/.exec(check)
  const codes = (set) => [...set.matchAll(/\\u([0-9A-F]{4})(?:-\\u([0-9A-F]{4}))?/g)].flatMap(([, from, to = from]) => {
    const [first, last] = [parseInt(from, 16), parseInt(to, 16)]
    return Array.from({ length: last - first + 1 }, (_, index) => first + index)
  })
  assert.ok(codes(hidden).length > 20)
  for (const code of [0x00, 0x09, 0x0a, 0x1f, 0x7f, 0x85, ...codes(hidden)]) {
    assert.equal(accepts(`Maths${String.fromCodePoint(code)}group`), false, `U+${code.toString(16)} inside a name`)
  }
  assert.ok(codes(blank).length > 5)
  for (const code of codes(blank)) assert.equal(accepts(String.fromCodePoint(code)), false, `only U+${code.toString(16)}`)
})

test('names in any script are kept, trimmed, and counted in characters', () => {
  for (const name of ['Maths', 'गणित समूह', 'क्\u200dष', '👩\u200d🎓 finals', 'مجموعة الدراسة', 'A']) assert.equal(groupNameSchema.parse(`  ${name} `), name)
  assert.equal(accepts('a'.repeat(80)), true)
  assert.equal(accepts('a'.repeat(81)), false)
  assert.equal(accepts('📚'.repeat(80)), true, 'the database counts characters, not UTF-16 units')
  assert.equal(accepts('📚'.repeat(81)), false)
  for (const empty of ['', '   ', undefined, null, 4]) assert.equal(accepts(empty), false)
})

test('an invitation lasts 1 to 365 whole days, or never expires when that is chosen', () => {
  const days = (value, never = '') => inviteDaysSchema.safeParse({ days: value, never })
  assert.equal(days('1').data, 1)
  assert.equal(days(' 365 ').data, 365)
  assert.equal(days('', 'yes').data, null)
  assert.equal(days('7', 'yes').data, null)
  // An empty box must not quietly make a link that works forever.
  for (const bad of ['', '0', '366', '-1', '1.5', '1e2', 'seven']) assert.equal(days(bad).success, false, bad)
})

test('each timer state reads as words', () => {
  const read = (row) => memberStatus({ kind: null, state: null, subject: null, focused_seconds: null, ...row })
  assert.deepEqual(read({ kind: 'study', state: 'focus', subject: 'Physics', focused_seconds: 2520 }), { state: 'active', label: 'Studying', detail: 'Physics · 42 min' })
  assert.deepEqual(read({ kind: 'work', state: 'focus', focused_seconds: 3660 }), { state: 'active', label: 'Working', detail: '1 h 1 min' })
  assert.deepEqual(read({ kind: 'study', state: 'break', focused_seconds: 1500 }), { state: 'break', label: 'On a break', detail: '25 min of focus so far' })
  assert.deepEqual(read({ kind: 'study', state: 'paused', focused_seconds: 30 }), { state: 'paused', label: 'Paused', detail: 'under 1 min of focus so far' })
  assert.deepEqual(read({}), { state: 'idle', label: 'Idle', detail: null })
})

test('focus time is rounded down to minutes', () => {
  assert.deepEqual([0, 59, 60, 3599, 3600, 57600].map(formatFocus), ['0 min', 'under 1 min', '1 min', '59 min', '1 h', '16 h'])
})

test('an unknown board period falls back to today', () => {
  assert.equal(parseBoardPeriod('month'), 'month')
  for (const other of [undefined, '', 'decade', 'constructor']) assert.equal(parseBoardPeriod(other), 'day')
})

test('the invitation address is a path inside the app', () => {
  assert.equal(invitePath('11111111-1111-4111-8111-111111111111'), '/groups/join/11111111-1111-4111-8111-111111111111')
})
