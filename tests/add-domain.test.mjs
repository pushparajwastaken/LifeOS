import assert from 'node:assert/strict'
import test from 'node:test'
import { matchSubject } from '../features/academic/subject-match.ts'
import { readAdd } from '../features/add/add-domain.ts'
import { readTaskTitle } from '../features/quick-add/quick-add-domain.ts'

const TODAY = '2026-12-29' // A Tuesday.
const SUBJECTS = [{ id: 'bio', name: 'Biology' }, { id: 'maths', name: 'Maths' }, { id: 'art', name: 'Art' }]

for (const [text, kind, title, date, subjectId] of [
  ['Biology essay friday', 'todo', 'Biology essay', '2027-01-01', 'bio'],
  ['Maths final 12 january', 'exam', 'Maths final', '2027-01-12', 'maths'],
  ['Maths final', 'exam', 'Maths final', null, 'maths'],
  ['Read 10 min every day', 'habit', 'Read 10 min', null, null],
  ['Study for maths test friday', 'todo', 'Study for maths test', '2027-01-01', 'maths'],
  ['Test the microphone', 'todo', 'Test the microphone', null, null],
  ['Final draft tomorrow', 'todo', 'Final draft', '2026-12-30', null],
  ['Party 31 february', 'todo', 'Party 31 february', null, null],
  ['Start essay', 'todo', 'Start essay', null, null],
  ['Call mum next friday', 'todo', 'Call mum next friday', null, null],
  ['Biology exam on 3 feb', 'exam', 'Biology exam', '2027-02-03', 'bio'],
  ['Revise biology exam notes', 'todo', 'Revise biology exam notes', null, 'bio'],
  ['Examine the results', 'todo', 'Examine the results', null, null],
  ['Meditate daily', 'habit', 'Meditate', null, null],
  ['  ', 'todo', '', null, null],
]) {
  test(`“${text}” is suggested as ${kind}`, () => {
    assert.deepEqual(readAdd(text, TODAY, SUBJECTS), { kind, title, date, subjectId })
  })
}

test('a kind chosen by hand wins, and the text is read for that kind', () => {
  assert.deepEqual(readAdd('Biology essay friday', TODAY, SUBJECTS, 'exam'), { kind: 'exam', title: 'Biology essay', date: '2027-01-01', subjectId: 'bio' })
  assert.deepEqual(readAdd('Biology essay friday', TODAY, SUBJECTS, 'note'), { kind: 'note', title: 'Biology essay friday', date: null, subjectId: 'bio' })
  assert.deepEqual(readAdd('Biology flashcards', TODAY, SUBJECTS, 'habit'), { kind: 'habit', title: 'Biology flashcards', date: null, subjectId: null })
  assert.deepEqual(readAdd('Read every day', TODAY, SUBJECTS, 'todo'), { kind: 'todo', title: 'Read every day', date: null, subjectId: null })
})

test('before the time zone is known no date is read', () => {
  assert.deepEqual(readAdd('Biology essay friday', null, SUBJECTS), { kind: 'todo', title: 'Biology essay friday', date: null, subjectId: 'bio' })
})

test('a subject matches as whole words, in any case, longest name first', () => {
  const subjects = [{ id: '1', name: 'Science' }, { id: '2', name: 'Computer Science' }, { id: '3', name: 'C++' }, { id: '4', name: 'Économie' }]
  assert.equal(matchSubject('computer SCIENCE homework', subjects)?.id, '2')
  assert.equal(matchSubject('Science homework', subjects)?.id, '1')
  assert.equal(matchSubject('C++ lab', subjects)?.id, '3')
  assert.equal(matchSubject('économie chapitre 2', subjects)?.id, '4')
  assert.equal(matchSubject('Sciences', subjects), null)
  assert.equal(matchSubject('anything', [{ id: '5', name: '  ' }]), null)
})

test('days with a month are read in both boxes, and mean the next such day', () => {
  const due = (text, today = TODAY) => readTaskTitle(text, today).due?.date ?? null
  assert.equal(due('Essay 12 january'), '2027-01-12')
  assert.equal(due('Essay 12 jan'), '2027-01-12')
  assert.equal(due('Essay january 12'), '2027-01-12')
  assert.equal(due('Essay 12th January'), '2027-01-12')
  assert.equal(due('Essay 30 december'), '2026-12-30')
  assert.equal(due('Essay 29 december'), '2026-12-29')
  assert.equal(due('Essay 28 december'), '2027-12-28')
  assert.equal(due('Essay 29 february'), null)
  assert.equal(due('Essay 29 february', '2027-05-01'), '2028-02-29')
  assert.equal(due('Essay 12 january 2028'), '2028-01-12')
  assert.equal(due('Essay 0 january'), null)
  assert.equal(due('Essay every 12 january'), null)
  assert.deepEqual(readTaskTitle('Essay due on the 12th january', TODAY), { title: 'Essay', due: { date: '2027-01-12', phrase: 'due on the 12th january' } })
})
