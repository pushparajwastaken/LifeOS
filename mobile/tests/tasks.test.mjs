import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { USER, phone } from './helpers/local.mjs'

const { loadPlanner, loadTask, loadTasks, taskDetail, taskFields } = await load('src/data/tasks.ts')
const { missingFields, pickedDate, pickedTime, pickerStart } = await load('src/data/form-fields.ts')
const { READY } = await load('src/data/ready.ts')
const { runAction } = await load('src/platform/run-action.ts')
const { createTaskPageAction, updateTaskAction } = await load('../features/tasks/task-actions.ts')
const { planTaskAction, saveDailyReviewAction } = await load('../features/planner/planner-actions.ts')

const OPEN = { view: 'open', pillar: null, query: null }
const valuesOf = (fields) => Object.fromEntries(fields.map(({ name, value, kind }) => [name, value ?? (kind === 'many' ? [] : '')]))
async function withTask(values) {
  const device = await phone()
  const { notice } = await runAction(createTaskPageAction, { ...valuesOf(taskFields()), title: 'Call', ...values })
  assert.equal(notice, 'task-created')
  const { tasks } = await loadTasks(device.client, USER, OPEN)
  return { ...device, task: tasks[0] }
}

test('saving the task form without changes keeps the task as it was', async () => {
  const { client, task } = await withTask({ dueDate: '2031-03-04', dueTime: '09:30', estimatedMinutes: '25', repeat: 'weekly', pillar: 'physical', priority: 'high', description: 'Ask about Friday' })
  assert.equal((await runAction(updateTaskAction, { ...valuesOf(taskFields(task)), taskId: task.id })).notice, 'task-updated')
  assert.deepEqual((await loadTask(client, USER, task.id)).task, task)
  assert.equal((await loadTask(client, USER, crypto.randomUUID())).task, null)
})

test('the task form has every field of the website\'s form', () => {
  const source = readFileSync(new URL('../../features/tasks/components/tasks-page.tsx', import.meta.url), 'utf8')
  const form = source.slice(source.indexOf('function TaskFields'), source.indexOf('function StatusForm'))
  assert.deepEqual(taskFields().map(({ name }) => name).sort(), [...form.matchAll(/ name="(\w+)"/g)].map((match) => match[1]).sort())
})

test('a task is planned, moved and reviewed on the phone', async () => {
  const { client, task } = await withTask({})
  const { today, backlog } = await loadPlanner(client, USER, null)
  assert.equal(backlog.length, 1)
  assert.equal((await runAction(planTaskAction, { taskId: task.id, intent: 'plan', date: today, expectedDue: '' })).notice, 'planner-plan')
  const planned = (await loadPlanner(client, USER, null)).planned
  assert.equal(planned.length, 1)
  assert.equal((await runAction(planTaskAction, { taskId: task.id, intent: 'next_day', date: today, expectedDue: planned[0].dueAt })).notice, 'planner-next-day')
  assert.equal((await loadPlanner(client, USER, null)).planned.length, 0)
  for (const learned of ['One', 'Two']) assert.equal((await runAction(saveDailyReviewAction, { date: today, learned })).notice, 'review-saved')
  assert.equal((await loadPlanner(client, USER, null)).review.learned, 'Two')
})

test('a task\'s line says when it is due', () => {
  const task = { priority: 'medium', dueAt: '2031-03-04T23:59:00Z', estimatedMinutes: null }
  assert.equal(taskDetail(task, '2031-03-04', 'UTC'), 'Due today')
  assert.equal(taskDetail(task, '2031-03-03', 'UTC'), 'Due tomorrow')
  assert.equal(taskDetail(task, '2031-03-06', 'UTC'), 'Was due Mar 4')
})

test('picked dates and times survive the picker, and required fields are named', () => {
  for (const date of ['2028-02-29', '2031-12-31', '2031-01-01']) assert.equal(pickedDate(pickerStart('date', date, new Date())), date)
  for (const time of ['00:00', '23:45']) assert.equal(pickedTime(pickerStart('time', time, new Date(2031, 0, 5))), time)
  assert.deepEqual(missingFields([{ name: 'a', label: 'A', required: true }, { name: 'b', label: 'B' }], { a: ' ', b: '' }), ['A'])
})

test('every section the app offers has a screen', () => {
  for (const path of READY) {
    const file = new URL(`../src/app${path === '/' ? '/index' : path}`, import.meta.url).href
    assert.ok(existsSync(new URL(`${file}.tsx`)) || existsSync(new URL(`${file}/index.tsx`)), path)
  }
})
