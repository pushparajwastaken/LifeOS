import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  BOARD_SIZE, KINDS, MAX_DAY_HOURS, PERCENT_MIN_PEOPLE, PERIODS, boardHref, focusLabel, nextReset, parseKind, parsePeriod, rankBadge, resetLabel,
} from '../features/leaderboard/leaderboard-domain.ts'

const migration = readFileSync(new URL('../supabase/migrations/20261229110000_sharing_and_rankings.sql', import.meta.url), 'utf8')
const listAfter = (pattern) => pattern.exec(migration)[1].split(',').map((value) => value.trim().replaceAll("'", ''))

test('periods, filters and limits match the database', () => {
  assert.deepEqual([...PERIODS], listAfter(/p_period not in \(([^)]*)\)/))
  assert.deepEqual([...KINDS], listAfter(/p_kind not in \(([^)]*)\)/))
  assert.equal(MAX_DAY_HOURS * 3600, Number(/least\(per_day\.seconds, (\d+)\)/.exec(migration)[1]))
  assert.equal(BOARD_SIZE, Number(/b\.board_place <= (\d+) or b\.mine/.exec(migration)[1]))
})

test('the address chooses the board; anything unknown falls back to today and all', () => {
  assert.equal(parsePeriod('month'), 'month')
  assert.equal(parseKind('work'), 'work')
  for (const bad of [undefined, '', 'decade', 'DAY', 'constructor']) {
    assert.equal(parsePeriod(bad), 'day')
    assert.equal(parseKind(bad), 'all')
  }
  assert.equal(parsePeriod(['week', 'year']), 'week')
})

test('changing the period keeps the filter and the other way round', () => {
  assert.equal(boardHref('day', 'all'), '/leaderboard')
  assert.equal(boardHref('week', 'all'), '/leaderboard?period=week')
  assert.equal(boardHref('day', 'work'), '/leaderboard?kind=work')
  assert.equal(boardHref('year', 'study'), '/leaderboard?period=year&kind=study')
})

test('periods end at midnight UTC, and weeks on Monday', () => {
  const at = (period, now) => nextReset(period, new Date(now)).toISOString()
  assert.equal(at('day', '2026-12-29T23:59:59Z'), '2026-12-30T00:00:00.000Z')
  assert.equal(at('week', '2026-12-29T10:00:00Z'), '2027-01-04T00:00:00.000Z')
  assert.equal(at('week', '2026-12-28T00:00:00Z'), '2027-01-04T00:00:00.000Z', 'a Monday starts a new week')
  assert.equal(at('week', '2027-01-03T23:59:59Z'), '2027-01-04T00:00:00.000Z', 'Sunday is the last day')
  assert.equal(at('month', '2026-12-31T12:00:00Z'), '2027-01-01T00:00:00.000Z')
  assert.equal(at('month', '2028-02-29T12:00:00Z'), '2028-03-01T00:00:00.000Z')
  assert.equal(at('year', '2026-01-01T00:00:00Z'), '2027-01-01T00:00:00.000Z')
})

test('the reset time is shown in the timezone of the user', () => {
  const now = new Date('2026-12-29T10:00:00Z')
  assert.match(resetLabel('day', now, 'Asia/Kolkata'), /^Wednesday, December 30,? (at )?5:30\sAM$/)
  assert.match(resetLabel('day', now, 'America/New_York'), /^Tuesday, December 29,? (at )?7:00\sPM$/)
  assert.match(resetLabel('year', now, 'UTC'), /January 1, 2027/, 'a reset in another year names the year')
})

test('focus time is rounded down to whole minutes', () => {
  assert.equal(focusLabel(60), '1 min')
  assert.equal(focusLabel(3599), '59 min')
  assert.equal(focusLabel(7500), '2 h 5 min')
  assert.equal(focusLabel(36_000_000), '10,000 h')
})

test('first place is named, on small and large boards', () => {
  assert.deepEqual(rankBadge(1, 6, 'week'), { title: '#1 this week', detail: '#1 of 6 people on the leaderboard' })
  assert.deepEqual(rankBadge(1, 1, 'day'), { title: '#1 today', detail: '#1 of 1 person on the leaderboard' })
  assert.deepEqual(rankBadge(1, 40, 'year'), { title: '#1 this year', detail: 'Top 3% of the 40 people on the leaderboard' })
})

test('from 20 people everyone sees a percentage, below that a place', () => {
  assert.equal(PERCENT_MIN_PEOPLE, 20)
  assert.deepEqual(rankBadge(2, 19, 'month'), { title: '#2 of 19', detail: 'people on the leaderboard' })
  assert.deepEqual(rankBadge(2, 20, 'month'), { title: 'Top 10%', detail: 'of the 20 people on the leaderboard' })
  assert.deepEqual(rankBadge(20, 20, 'month'), { title: 'Top 100%', detail: 'of the 20 people on the leaderboard' })
  assert.equal(rankBadge(1234, 5000, 'month').detail, 'of the 5,000 people on the leaderboard')
})

test('the percentage is rounded up, never past an exact value', () => {
  assert.equal(rankBadge(2, 1000, 'day').title, 'Top 1%')
  assert.equal(rankBadge(11, 1000, 'day').title, 'Top 2%')
  // 7 / 100 * 100 is 7.000000000000001 in floating point.
  for (let place = 2; place <= 100; place += 1) assert.equal(rankBadge(place, 100, 'day').title, `Top ${place}%`)
})

test('no place means no badge', () => {
  assert.equal(rankBadge(null, 0, 'day'), null)
})
