import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { addExamAction, updateExamAction, deleteExamAction, skipExamResultAction, chooseExamSubjectAction } = await load('features/academic/exam-actions.ts')
const { addAssessmentAction } = await load('features/academic/academic-actions.ts')
const { getExams, getExamForResult } = await load('features/academic/exam-service.ts')
const { getDashboardData } = await load('features/dashboard/dashboard-service.ts')
const { QUEST_NOTICES } = await load('features/quests/quest-notices.ts')

const EXAM = '11111111-1111-4111-8111-111111111111'
const MATHS = '22222222-2222-4222-8222-222222222222'
const PHYSICS = '33333333-3333-4333-8333-333333333333'
const THEIRS = '44444444-4444-4444-8444-444444444444'
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

const exam = (extra) => ({ id: EXAM, user_id: 'user-1', title: 'Maths final', exam_date: day(-3), exam_time: null, subject_id: MATHS, assessment_id: null, result_skipped: false, notes: null, ...extra })
const setup = (exams = [exam()]) => fakeSupabase({
  profiles: [],
  exams,
  assessments: [],
  subjects: [{ id: MATHS, user_id: 'user-1', name: 'Maths', color: 'sage' }, { id: PHYSICS, user_id: 'user-1', name: 'Physics', color: 'sky' }, { id: THEIRS, user_id: 'user-2', name: 'Theirs', color: 'sky' }],
})
const run = async (action, client, fields) => {
  const url = new URL(await runAction(action, client, fields), 'http://x')
  const notice = url.searchParams.get('notice')
  assert.ok(Object.hasOwn(QUEST_NOTICES, notice), `no text for ${notice}`)
  return { notice, path: url.pathname, exam: url.searchParams.get('exam'), hash: url.hash }
}
const details = { title: 'Maths final', date: day(12), time: '', subjectId: '', notes: '' }
const result = { subjectId: MATHS, examId: EXAM, title: 'Maths final', date: day(-3), score: '80', maxScore: '100', questions: '', notes: '' }

test('adding an exam saves it for the signed-in user', async () => {
  const client = setup([])
  assert.equal((await run(addExamAction, client, { ...details, time: '09:30', subjectId: MATHS, notes: 'Room 4' })).notice, 'exam-added')
  const [{ id, created_at, ...saved }] = client.tables.exams
  assert.ok(id && created_at)
  assert.deepEqual(saved, { user_id: 'user-1', title: 'Maths final', exam_date: day(12), exam_time: '09:30', subject_id: MATHS, notes: 'Room 4' })
})

test('an invalid exam is not saved', async () => {
  const client = setup([])
  assert.equal((await run(addExamAction, client, { ...details, title: ' ' })).notice, 'exam-invalid')
  assert.equal(client.tables.exams.length, 0)
})

test("another user's subject is refused when adding, editing and choosing", async () => {
  const client = setup()
  assert.equal((await run(addExamAction, client, { ...details, subjectId: THEIRS })).notice, 'record-not-found')
  assert.equal((await run(updateExamAction, client, { ...details, examId: EXAM, subjectId: THEIRS })).notice, 'record-not-found')
  assert.equal((await run(chooseExamSubjectAction, client, { examId: EXAM, subjectId: THEIRS })).notice, 'record-not-found')
  assert.deepEqual(client.tables.exams, [exam()])
})

test("another user's exam cannot be changed, deleted or given a result", async () => {
  const theirs = exam({ user_id: 'user-2' })
  const client = setup([{ ...theirs }])
  for (const [action, fields] of [
    [updateExamAction, { ...details, examId: EXAM }], [deleteExamAction, { examId: EXAM }], [skipExamResultAction, { examId: EXAM }],
    [chooseExamSubjectAction, { examId: EXAM, subjectId: PHYSICS }], [addAssessmentAction, result],
  ]) assert.equal((await run(action, client, fields)).notice, 'record-not-found')
  assert.deepEqual(client.tables.exams, [theirs])
  assert.equal(client.tables.assessments.length, 0)
})

test('editing changes the details', async () => {
  const client = setup()
  assert.equal((await run(updateExamAction, client, { ...details, examId: EXAM, title: 'Maths resit', date: day(-1), subjectId: PHYSICS })).notice, 'exam-updated')
  const [saved] = client.tables.exams
  assert.deepEqual([saved.title, saved.exam_date, saved.subject_id], ['Maths resit', day(-1), PHYSICS])
})

test('an invalid edit returns to the exam that was being edited', async () => {
  const client = setup()
  const back = await run(updateExamAction, client, { ...details, examId: EXAM, date: 'soon' })
  assert.deepEqual(back, { notice: 'exam-invalid', path: '/academic', exam: EXAM, hash: `#exam-${EXAM}` })
  assert.deepEqual(client.tables.exams, [exam()])
})

test('moving a declined exam to a future date asks for its result again', async () => {
  const client = setup([exam({ result_skipped: true })])
  await run(updateExamAction, client, { ...details, examId: EXAM, date: day(-1) })
  assert.equal(client.tables.exams[0].result_skipped, true)
  await run(updateExamAction, client, { ...details, examId: EXAM })
  assert.equal(client.tables.exams[0].result_skipped, false)
})

test('deleting an exam keeps its result', async () => {
  const client = setup([exam({ assessment_id: EXAM })])
  client.tables.assessments.push({ id: EXAM, user_id: 'user-1' })
  assert.equal((await run(deleteExamAction, client, { examId: EXAM })).notice, 'exam-deleted')
  assert.equal(client.tables.exams.length, 0)
  assert.equal(client.tables.assessments.length, 1)
})

test('"No result" is remembered', async () => {
  const client = setup()
  assert.equal((await run(skipExamResultAction, client, { examId: EXAM })).notice, 'exam-result-skipped')
  assert.equal(client.tables.exams[0].result_skipped, true)
})

test('an exam without a subject gets one, then goes to the result form', async () => {
  const client = setup([exam({ subject_id: null })])
  assert.deepEqual(await run(chooseExamSubjectAction, client, { examId: EXAM, subjectId: PHYSICS }), { notice: 'exam-updated', path: `/academic/${PHYSICS}`, exam: EXAM, hash: '#add-assessment' })
  assert.equal(client.tables.exams[0].subject_id, PHYSICS)
})

test('saving the result adds one assessment and links it', async () => {
  const client = setup([exam({ result_skipped: true })])
  assert.deepEqual(await run(addAssessmentAction, client, result), { notice: 'exam-result-added', path: `/academic/${MATHS}`, exam: null, hash: '#assessments' })
  const [saved] = client.tables.assessments
  assert.deepEqual([saved.user_id, saved.subject_id, saved.title, saved.assessed_on, saved.score], ['user-1', MATHS, 'Maths final', day(-3), 80])
  assert.equal(client.tables.exams[0].assessment_id, saved.id)
  assert.equal(client.tables.exams[0].result_skipped, false)
})

test('submitting the result twice keeps one assessment, with the latest score', async () => {
  const client = setup()
  await Promise.all([run(addAssessmentAction, client, result), run(addAssessmentAction, client, result)])
  assert.equal(client.tables.assessments.length, 1)
  assert.equal((await run(addAssessmentAction, client, { ...result, score: '85' })).notice, 'exam-result-added')
  assert.deepEqual(client.tables.assessments.map(({ score }) => score), [85])
})

test('a result whose link failed can be saved again without a duplicate', async () => {
  const client = setup()
  client.fail({ table: 'exams', operation: 'update' })
  assert.deepEqual(await run(addAssessmentAction, client, result), { notice: 'save-failed', path: `/academic/${MATHS}`, exam: EXAM, hash: '#assessments' })
  client.heal()
  assert.equal((await run(addAssessmentAction, client, result)).notice, 'exam-result-added')
  assert.equal(client.tables.assessments.length, 1)
  assert.equal(client.tables.exams[0].assessment_id, client.tables.assessments[0].id)
})

test('an invalid result keeps the form tied to the exam', async () => {
  const client = setup()
  assert.deepEqual(await run(addAssessmentAction, client, { ...result, score: '120' }), { notice: 'assessment-invalid', path: `/academic/${MATHS}`, exam: EXAM, hash: '#assessments' })
  assert.equal(client.tables.assessments.length, 0)
})

test('a result needs a finished exam of the same subject', async () => {
  for (const other of [exam({ exam_date: day(3) }), exam({ subject_id: PHYSICS }), exam({ subject_id: null })]) {
    const client = setup([other])
    assert.equal((await run(addAssessmentAction, client, result)).notice, 'record-not-found')
    assert.equal(client.tables.assessments.length, 0)
  }
})

test('an ordinary assessment is still added each time', async () => {
  const client = setup()
  const { examId, ...plain } = result
  assert.ok(examId)
  assert.equal((await run(addAssessmentAction, client, plain)).notice, 'assessment-added')
  await run(addAssessmentAction, client, plain)
  assert.equal(client.tables.assessments.length, 2)
  assert.equal(client.tables.exams[0].assessment_id, null)
})

test('failed saves are reported', async () => {
  for (const [action, fields, operation] of [[addExamAction, details, 'insert'], [updateExamAction, { ...details, examId: EXAM }, 'update'], [deleteExamAction, { examId: EXAM }, 'delete'], [skipExamResultAction, { examId: EXAM }, 'update']]) {
    const client = setup()
    client.fail({ table: 'exams', operation })
    assert.equal((await run(action, client, fields)).notice, 'save-failed', operation)
  }
})

test('the exam list belongs to the user and names each subject', async () => {
  const client = setup([exam({ id: 'soon', exam_date: day(5) }), exam({ subject_id: null }), exam({ id: 'theirs', user_id: 'user-2', exam_date: day(1) })])
  const data = await getExams(client, 'user-1', 'UTC')
  assert.deepEqual(data.upcoming.map(({ id }) => id), ['soon'])
  assert.deepEqual(data.past.map(({ id, subject_id }) => [id, subject_id]), [[EXAM, null]])
  assert.equal(data.hasLoadError, false)
  client.fail({ table: 'exams' })
  assert.equal((await getExams(client, 'user-1', 'UTC')).hasLoadError, true)
})

test('the result form is filled only for a finished exam of that subject without a result', async () => {
  const read = (extra, subject = MATHS) => getExamForResult(setup([exam(extra)]), 'user-1', EXAM, subject, 'UTC')
  assert.equal((await read())?.title, 'Maths final')
  assert.equal(await read({ assessment_id: EXAM }), null)
  assert.equal(await read({ exam_date: day(2) }), null)
  assert.equal(await read({}, PHYSICS), null)
  assert.equal(await getExamForResult(setup(), 'user-1', 'not-an-id', MATHS, 'UTC'), null)
})

test('Home shows the next upcoming exam only', async () => {
  const client = setup([exam({ id: 'later', exam_date: day(9) }), exam({ id: 'next', title: 'Physics', exam_date: day(4) }), exam(), exam({ id: 'theirs', user_id: 'user-2', exam_date: day(2) })])
  assert.deepEqual((await getDashboardData(client, 'user-1')).nextExam, { title: 'Physics', countdown: 'in 4 days' })
  assert.equal((await getDashboardData(setup(), 'user-1')).nextExam, null)
})

test('Home reports exams that could not be loaded', async () => {
  const client = setup()
  client.fail({ table: 'exams' })
  assert.equal((await getDashboardData(client, 'user-1')).hasLoadError, true)
})

test('exam titles on Home wrap and keep their case', () => {
  const css = readFileSync(new URL('../features/dashboard/home.module.css', import.meta.url), 'utf8')
  const rule = /\.exam \{([^}]*)\}/.exec(css)?.[1] ?? ''
  assert.match(rule, /overflow-wrap: anywhere/)
  assert.doesNotMatch(rule, /text-transform|nowrap|overflow: hidden/)
})
