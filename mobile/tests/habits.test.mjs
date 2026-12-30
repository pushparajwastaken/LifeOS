import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { USER, phone } from './helpers/local.mjs'

const { habitFormValues, habitNotice, habitTotals, reflectionDays, summarizeHabits } = await load('src/data/habits.ts')
const { runAction } = await load('src/platform/run-action.ts')
const { getHabitManagementData } = await load('../features/habits/habit-service.ts')
const actions = await load('../features/habits/habit-actions.ts')

const read = (client) => getHabitManagementData(client, USER)
async function withHabit(values = {}) {
  const device = await phone()
  const { today } = await read(device.client)
  const { notice } = await runAction(actions.createHabitAction, { ...habitFormValues(today), name: 'Walk', ...values })
  assert.equal(notice, 'habit-created')
  const data = await read(device.client)
  return { ...device, today, data, habit: data.habits[0] }
}

test('a habit is created, ticked and undone on the phone', async () => {
  const { client, today, habit } = await withHabit()
  const tick = (mode) => runAction(actions.saveHabitCheckInAction, { habitId: habit.id, logDate: today, origin: 'overview', mode })
  assert.equal((await tick('complete')).notice, 'habit-saved')
  let data = await read(client)
  assert.equal(summarizeHabits(data).doneToday, 1)
  assert.equal(habitTotals(habit, data.logs, today).current, 1)
  assert.equal((await tick('undo')).notice, 'habit-cleared')
  data = await read(client)
  assert.deepEqual([summarizeHabits(data).doneToday, summarizeHabits(data).scheduled.length], [0, 1])
})

test('saving the edit form without changes keeps the whole design', async () => {
  const { client, today, habit } = await withHabit({ cue: 'After tea', twoMinuteVersion: 'One lap', isKeystone: 'on', daysOfWeek: ['1', '3'], trackingType: 'duration', targetValue: '20', unit: 'minutes', location: 'Park' })
  assert.equal((await runAction(actions.updateHabitAction, habitFormValues(today, habit))).notice, 'habit-updated')
  const [after] = (await read(client)).habits
  const design = ({ name, pillar, schedule, tracking_type, target_value, unit }) => ({ name, pillar, schedule, tracking_type, target_value, unit })
  assert.deepEqual(design(after), design(habit))
  assert.equal(after.schedule.behavior.cue, 'After tea')
})

test('a missed day can be reflected on, but not one that is done', async () => {
  const { client, today, habit } = await withHabit()
  assert.deepEqual(reflectionDays(habit, [], today), [today])
  await runAction(actions.saveHabitCheckInAction, { habitId: habit.id, logDate: today, origin: 'detail', mode: 'complete' })
  assert.deepEqual(reflectionDays(habit, (await read(client)).logs, today), [])
})

test('every message the website has for habits is also in the app, with the right tone', () => {
  const source = readFileSync(new URL('../../features/habits/components/habit-detail.tsx', import.meta.url), 'utf8')
  const codes = [...source.matchAll(/^ {2}'([a-z-]+)': '/gm)].map((match) => match[1])
  assert.ok(codes.length >= 18, String(codes.length))
  const unknown = habitNotice('no-such-code')
  assert.equal(unknown.tone, 'error')
  for (const code of codes) assert.notEqual(habitNotice(code).text, unknown.text, code)
})
