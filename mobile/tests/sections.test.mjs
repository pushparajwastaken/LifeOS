// Every form in the app must send what the website's form sends, and saving one unchanged must change nothing.
import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { names, save, valuesOf, websiteFields } from './helpers/forms.mjs'
import { USER, phone } from './helpers/local.mjs'

const { runAction } = await load('src/platform/run-action.ts')
const goals = await load('src/data/goals.ts')
const goalActions = await load('../features/goals/goal-actions.ts')
const physical = await load('src/data/physical.ts')
const physicalActions = await load('../features/physical/physical-actions.ts')
const learning = await load('src/data/learning.ts')
const learningActions = await load('../features/learning/learning-actions.ts')
const communication = await load('src/data/communication.ts')
const communicationActions = await load('../features/communication/communication-actions.ts')

const NOW = { timeZone: 'Asia/Kolkata', today: '2026-12-29', nowTime: '09:00' }

test('forms ask for the same fields as the website', () => {
  assert.deepEqual(names(goals.goalFields(NOW.today)), websiteFields('goals/components/goal-fields.tsx'))
  assert.deepEqual(names(learning.sessionFields(NOW)), websiteFields('learning/components/session-form.tsx'))
  assert.deepEqual(names(communication.speakingFields(NOW.today, NOW.nowTime)), websiteFields('communication/components/communication-overview.tsx', 'action={logSpeakingAction}', '</form>'))
  assert.deepEqual(names(communication.videoFields({ title: 'A' })), websiteFields('communication/components/communication-overview.tsx', 'action={updateVideoAction}', '</form>'))
})

test('a goal keeps its design, and readings and milestones count', async () => {
  const { client } = await phone()
  const read = async () => (await goals.loadGoals(client, USER, 'active')).goals[0]
  assert.equal(await save(goalActions.createGoalAction, { ...valuesOf(goals.goalFields(NOW.today)), title: 'Run', period: 'custom', endsOn: '2027-06-01', targetValue: '300', unit: 'km' }), 'goal-created')
  const goal = await read()
  assert.equal(await save(goalActions.updateGoalAction, { ...valuesOf(goals.goalFields(NOW.today, goal)), goalId: goal.id }), 'goal-updated')
  assert.deepEqual(await read(), goal)
  const { today } = await goals.loadGoals(client, USER, 'active')
  assert.equal(await save(goalActions.addProgressAction, { goalId: goal.id, value: '75', date: today }), 'progress-added')
  assert.equal(goals.goalProgressText(await read()), '75 km of 300 km, 25%')
  assert.equal(await save(goalActions.addGoalMilestoneAction, { goalId: goal.id, title: 'Half' }), 'goal-milestone-added')
  const { detail } = await goals.loadGoal(client, USER, goal.id)
  assert.equal(await save(goalActions.toggleGoalMilestoneAction, { goalId: goal.id, milestoneId: detail.milestones[0].id, done: 'true' }), 'goal-milestone-done')
})

test('each kind of physical entry can be logged, read and deleted', async () => {
  const { client } = await phone()
  const read = () => physical.loadPhysical(client, USER)
  const forms = physical.physicalForms(await read())
  const { today } = await read()
  assert.equal(await save(physicalActions.logWorkoutAction, { ...valuesOf(forms.workout), title: 'Legs' }), 'workout-logged')
  assert.equal(await save(physicalActions.logWorkoutAction, { ...valuesOf(forms.workout), restDay: ['on'] }), 'rest-day-logged')
  for (const [action, fields] of [
    [physicalActions.logRunAction, { ...valuesOf(forms.run), distance: '5', duration: '25:00' }], [physicalActions.logSleepAction, { ...valuesOf(forms.sleep), date: today, hours: '7' }],
    [physicalActions.logBodyAction, { ...valuesOf(forms.body), weight: '72.4' }],
  ]) assert.doesNotMatch(await save(action, fields), /invalid|failed|future/)
  const { activity, timeZone } = await read()
  assert.equal(activity.length, 5)
  const titles = activity.map((item) => physical.describeActivity(item, timeZone).title)
  for (const title of ['Legs', 'Rest day', 'Run, 5 km', 'Weight, 72.4 kg']) assert.ok(titles.includes(title), `${title} in ${titles}`)

  const workout = activity.find((item) => item.kind === 'workout' && !item.workout.rest_day)
  assert.equal(await save(physicalActions.addExerciseAction, { workoutId: workout.id, name: 'Squat' }), 'exercise-added')
  const [exercise] = (await physical.loadWorkout(client, USER, workout.id)).detail.exercises
  assert.equal(await save(physicalActions.addSetAction, { workoutId: workout.id, exerciseId: exercise.id, reps: '8', weight: '60', unit: 'kg' }), 'set-added')
  assert.equal((await physical.loadWorkout(client, USER, workout.id)).detail.exercises[0].sets.length, 1)
  for (const item of activity) await save(physicalActions.deletePhysicalEntryAction, { kind: item.kind, entryId: item.id })
  assert.equal((await read()).activity.length, 0)
})

test('a learning session keeps its values, and can be deleted and restored', async () => {
  const { client } = await phone()
  const read = () => learning.loadLearning(client, USER)
  assert.doesNotMatch(await save(learningActions.logSessionAction, { ...valuesOf(learning.sessionFields(await read())), topic: 'Tamil', durationMinutes: '30', pillar: 'personal', notes: 'Verbs' }), /invalid|failed/)
  const before = await read()
  assert.doesNotMatch(await save(learningActions.updateSessionAction, { ...valuesOf(learning.sessionFields({ ...before, session: before.sessions[0] })), sessionId: before.sessions[0].id }), /invalid|failed/)
  const plain = ({ topic, minutes, pillar, notes, session_type, localDate }) => ({ topic, minutes, pillar, notes, session_type, localDate })
  assert.deepEqual(plain((await read()).sessions[0]), plain(before.sessions[0]))
  await save(learningActions.deleteSessionAction, { sessionId: before.sessions[0].id })
  assert.deepEqual([(await read()).sessions.length, (await read()).deleted.length], [0, 1])
  await save(learningActions.restoreSessionAction, { sessionId: before.sessions[0].id })
  assert.equal((await read()).sessions.length, 1)
})

test('a link that is no longer offered stays chosen', () => {
  assert.deepEqual(learning.linkOptions('None', [{ id: 'a', title: 'A' }], 'gone').at(-1), { value: 'gone', label: 'Current one (keep)' })
  assert.equal(learning.linkOptions('None', [{ id: 'a', title: 'A' }], 'a').length, 2)
})

test('practice is logged and a video moves through its stages', async () => {
  const { client } = await phone()
  const read = () => communication.loadCommunication(client, USER)
  const now = await read()
  assert.doesNotMatch(await save(communicationActions.logSpeakingAction, { ...valuesOf(communication.speakingFields(now.today, now.nowTime)), minutes: '15', rating: '4' }), /invalid|failed|future/)
  await save(communicationActions.addVideoAction, { title: 'Intro' })
  const [video] = (await read()).videos
  await save(communicationActions.moveVideoAction, { videoId: video.id, direction: 'forward' })
  await save(communicationActions.updateVideoAction, { ...valuesOf(communication.videoFields(video)), videoId: video.id, minutes: '3' })
  const after = await read()
  assert.deepEqual([after.sessions.length, after.videos[0].status, after.videos[0].duration_seconds], [1, 'scripting', 180])
})
