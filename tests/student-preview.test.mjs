import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SAMPLE_TASKS, STUDENT_START, studentView, updateStudentPreview } from '../features/landing/student-preview-domain.ts'

const run = (...actions) => actions.reduce(updateStudentPreview, STUDENT_START)
const view = (...actions) => studentView(run(...actions))
const done = (id) => ({ type: 'done', id })
const start = (id) => ({ type: 'start', id })
const tick = { type: 'tick' }
const stop = { type: 'stop' }
const [maths, essay, chapter] = SAMPLE_TASKS

test('the sample day is a student’s, in the order Today uses', () => {
  assert.deepEqual(SAMPLE_TASKS.map(({ title, due }) => [title, due]), [['Maths problem set', 'Due tomorrow'], ['Biology essay', 'Due Friday'], ['Read chapter 4', undefined]])
  const { first, then, timer, saved, message } = view()
  assert.deepEqual([first, then, timer, saved, message], [maths, [essay, chapter], null, null, ''])
})

test('the clock runs, and stopping says what was saved', () => {
  assert.deepEqual(view(start(essay.id), tick, tick, tick).timer, { title: 'Biology essay', minutes: 3 })
  const stopped = view(start(essay.id), tick, tick, tick, stop)
  assert.equal(stopped.timer, null)
  assert.equal(stopped.saved, 'Biology essay: 3 min saved.')
  assert.equal(stopped.message, stopped.saved)
  assert.equal(view(start(essay.id), stop).saved, 'Biology essay: 1 min saved.', 'a very quick stop is not “0 min”')
  assert.equal(view(start(essay.id), tick, stop, start(maths.id)).saved, null)
})

test('only one timer runs, and it stops counting after two hours', () => {
  const second = view(start(essay.id), tick, start(maths.id))
  assert.deepEqual([second.timer, second.message], [{ title: 'Biology essay', minutes: 1 }, 'A timer is already running.'])
  assert.equal(view(start(essay.id), ...Array(500).fill(tick)).timer.minutes, 120)
})

test('nothing happens without a timer or with an unknown to-do', () => {
  for (const action of [tick, stop, start('nope'), done('nope')]) assert.deepEqual(run(action), STUDENT_START)
  assert.deepEqual(run(done(essay.id), start(essay.id)), run(done(essay.id)))
  assert.deepEqual(run(done(essay.id), done(essay.id)), run(done(essay.id)))
})

test('ticking off brings up the next to-do, and starting again brings everything back', () => {
  const next = view(done(maths.id))
  assert.deepEqual([next.first, next.then, next.message], [essay, [chapter], 'Maths problem set: done. Next: Biology essay.'])
  const all = [start(chapter.id), ...SAMPLE_TASKS.map(({ id }) => done(id))]
  assert.deepEqual([view(...all).first, view(...all).message], [undefined, 'Read chapter 4: done. All done for today.'])
  assert.deepEqual({ ...run(...all, { type: 'start-again' }), message: '' }, STUDENT_START)
})

test('visitors see the student page only once new accounts get that layout', () => {
  const page = readFileSync(new URL('../app/welcome/page.tsx', import.meta.url), 'utf8')
  assert.match(page, /const students = DEFAULT_LAYOUT === 'students'/)
  assert.match(page, /return students \? <StudentLanding \/> : <LandingPage \/>/)
})
