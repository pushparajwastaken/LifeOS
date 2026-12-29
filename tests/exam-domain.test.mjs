import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  EXAM_LIMITS, awaitsResult, countdownLabel, daysUntil, examClock, examInputSchema, examTimeLabel, isPastExam, nextExam, splitExams,
} from '../features/academic/exam-domain.ts'
import { ACADEMIC_LIMITS } from '../features/academic/academic-domain.ts'

const SUBJECT = '11111111-1111-4111-8111-111111111111'
const input = (extra) => examInputSchema.safeParse({ title: 'Maths final', date: '2027-01-10', time: '', subjectId: '', notes: '', ...extra })
const exam = (extra) => ({ id: 'e', title: 'Maths final', exam_date: '2027-01-10', exam_time: null, assessment_id: null, result_skipped: false, ...extra })
const now = { date: '2027-01-10', time: '10:00' }

test('exam limits match the database checks', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261229100000_study_features.sql', import.meta.url), 'utf8')
  assert.equal(EXAM_LIMITS.title, Number(/exams_title_check\s+check \(btrim\(title\) <> '' and char_length\(title\) <= (\d+)\)/.exec(sql)[1]))
  assert.equal(EXAM_LIMITS.notes, Number(/exams_notes_check\s+check \(notes is null or char_length\(notes\) <= (\d+)\)/.exec(sql)[1]))
})

test('an exam title always fits the assessment made from it', () => {
  assert.ok(EXAM_LIMITS.title <= ACADEMIC_LIMITS.assessment)
})

test('optional exam details may be left empty', () => {
  assert.deepEqual(input().data, { title: 'Maths final', date: '2027-01-10', time: null, subjectId: null, notes: null })
  assert.deepEqual(input({ title: '  Physics ', time: '09:30', subjectId: SUBJECT, notes: ' Room 4 ' }).data, { title: 'Physics', date: '2027-01-10', time: '09:30', subjectId: SUBJECT, notes: 'Room 4' })
})

test('an exam needs a name, a real date and valid details', () => {
  for (const bad of [{ title: '  ' }, { title: 'x'.repeat(181) }, { date: '' }, { date: '2027-02-30' }, { time: '25:00' }, { time: '9' }, { subjectId: 'maths' }, { notes: 'x'.repeat(2001) }]) {
    assert.equal(input(bad).success, false, JSON.stringify(bad).slice(0, 40))
  }
  assert.ok(input({ title: 'x'.repeat(180), notes: 'x'.repeat(2000) }).success)
})

test('a line break in the notes counts once, as it does in the form', () => {
  const notes = `${'x'.repeat(1000)}\r\n${'x'.repeat(999)}`
  assert.equal(input({ notes }).data.notes.length, 2000)
})

test('days are counted by date, across month ends and clock changes', () => {
  assert.equal(daysUntil('2027-01-10', '2027-01-10'), 0)
  assert.equal(daysUntil('2027-01-10', '2026-12-29'), 12)
  assert.equal(daysUntil('2027-03-29', '2027-03-27'), 2)
})

test('the countdown says today, tomorrow or the number of days', () => {
  assert.equal(countdownLabel('2027-01-10', '2027-01-10'), 'today')
  assert.equal(countdownLabel('2027-01-11', '2027-01-10'), 'tomorrow')
  assert.equal(countdownLabel('2027-01-22', '2027-01-10'), 'in 12 days')
})

test('the clock follows the given timezone', () => {
  const instant = new Date('2027-01-09T20:30:00Z')
  assert.deepEqual(examClock(instant, 'Asia/Kolkata'), { date: '2027-01-10', time: '02:00' })
  assert.deepEqual(examClock(instant, 'America/New_York'), { date: '2027-01-09', time: '15:30' })
})

test('an exam is past after its day, or once its time today has passed', () => {
  assert.equal(isPastExam(exam({ exam_date: '2027-01-09' }), now), true)
  assert.equal(isPastExam(exam(), now), false)
  assert.equal(isPastExam(exam({ exam_time: '09:30:00' }), now), true)
  assert.equal(isPastExam(exam({ exam_time: '10:00:00' }), now), true)
  assert.equal(isPastExam(exam({ exam_time: '10:01:00' }), now), false)
  assert.equal(isPastExam(exam({ exam_date: '2027-01-11', exam_time: '09:00:00' }), now), false)
})

test('upcoming exams run soonest first and past ones newest first', () => {
  const list = [
    exam({ id: 'later', exam_date: '2027-02-01' }),
    exam({ id: 'old', exam_date: '2026-11-01' }),
    exam({ id: 'untimed' }),
    exam({ id: 'evening', exam_time: '18:00:00' }),
    exam({ id: 'morning', exam_time: '08:00:00' }),
    exam({ id: 'recent', exam_date: '2027-01-08' }),
  ]
  const { upcoming, past } = splitExams(list, now)
  assert.deepEqual(upcoming.map(({ id }) => id), ['evening', 'untimed', 'later'])
  assert.deepEqual(past.map(({ id }) => id), ['morning', 'recent', 'old'])
  assert.equal(nextExam(list, now).id, 'evening')
  assert.equal(nextExam([list[1]], now), null)
})

test('a result is asked for once the exam is over, unless it exists or was declined', () => {
  const over = { exam_date: '2027-01-09' }
  assert.equal(awaitsResult(exam(over), now), true)
  assert.equal(awaitsResult(exam(), now), false)
  assert.equal(awaitsResult(exam({ ...over, assessment_id: 'a' }), now), false)
  assert.equal(awaitsResult(exam({ ...over, result_skipped: true }), now), false)
})

test('exam times read like the other times in the app', () => {
  assert.equal(examTimeLabel('09:30:00').replace(/\s/g, ' '), '9:30 AM')
  assert.equal(examTimeLabel('14:05').replace(/\s/g, ' '), '2:05 PM')
})
