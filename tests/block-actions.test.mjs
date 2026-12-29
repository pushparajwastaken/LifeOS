import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { addBlockAction, deleteBlockAction, restoreBlockDayAction, skipBlockDayAction, updateBlockAction } = await load('features/planner/block-actions.ts')
const { addDays } = await load('features/planner/planner-domain.ts')
const { resolveNotice } = await load('features/quests/quest-notices.ts')

const USER = 'user-1'
const id = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`
const TODAY = new Date().toISOString().slice(0, 10)
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7
const NEXT_WEEK = addDays(TODAY, 7)

const series = (extra = {}) => ({
  id: id(1), user_id: USER, title: 'Maths', block_date: TODAY, start_time: '09:00:00', duration_minutes: 60, subject_id: null, task_id: null,
  repeat_days: [weekday(TODAY)], repeat_until: null, skipped_dates: [], updated_at: '2026-12-01T00:00:00Z', ...extra,
})
const form = (extra = {}) => ({ title: 'Maths', date: TODAY, time: '09:00', minutes: '60', subjectId: '', taskId: '', repeatDays: [], repeatUntil: '', viewDate: TODAY, ...extra })
const setup = (blocks = [], tables = {}) => fakeSupabase({ profiles: [{ id: USER, timezone: 'UTC' }], plan_blocks: blocks, ...tables })
const writes = (client) => client.calls.filter((call) => call.operation !== 'select')
const notice = (url) => {
  const code = new URL(url, 'https://lifeos.test').searchParams.get('notice')
  assert.ok(resolveNotice(code), `${code} has a text`)
  return code
}

test('a block is added for the signed-in user, and the page shows its day', async () => {
  const client = setup()
  const url = await runAction(addBlockAction, client, form({ date: NEXT_WEEK, user_id: 'someone-else' }))
  assert.equal(url, `/planner?view=timeline&date=${NEXT_WEEK}&notice=block-added`)
  const [row] = client.tables.plan_blocks
  assert.deepEqual([row.user_id, row.title, row.block_date, row.start_time, row.duration_minutes, row.repeat_days], [USER, 'Maths', NEXT_WEEK, '09:00', 60, null])
})

test('chosen weekdays are saved as a series', async () => {
  const client = setup()
  await runAction(addBlockAction, client, form({ repeatDays: ['3', '1'], repeatUntil: addDays(TODAY, 30) }))
  assert.deepEqual([client.tables.plan_blocks[0].repeat_days, client.tables.plan_blocks[0].repeat_until], [[1, 3], addDays(TODAY, 30)])
})

test('invalid input saves nothing', async () => {
  for (const bad of [{ title: ' ' }, { time: '' }, { minutes: '4' }, { repeatDays: ['8'] }, { date: 'soon' }, { date: addDays(TODAY, 400) }]) {
    const client = setup()
    assert.equal(notice(await runAction(addBlockAction, client, form(bad))), 'block-invalid', JSON.stringify(bad))
    assert.deepEqual(writes(client), [])
  }
})

test('an invalid edit keeps the form open', async () => {
  const client = setup([series()])
  assert.equal(await runAction(updateBlockAction, client, form({ blockId: id(1), title: '' })), `/planner?view=timeline&block=${id(1)}&notice=block-invalid`)
})

test('a subject or task of another user is refused', async () => {
  const tables = () => ({ subjects: [{ id: id(50), user_id: 'someone-else' }], tasks: [{ id: id(60), user_id: 'someone-else' }] })
  for (const link of [{ subjectId: id(50) }, { taskId: id(60) }]) {
    for (const [action, fields] of [[addBlockAction, {}], [updateBlockAction, { blockId: id(1) }]]) {
      const client = setup([series()], tables())
      assert.equal(notice(await runAction(action, client, form({ ...link, ...fields }))), 'record-not-found')
      assert.deepEqual(writes(client), [])
    }
  }
})

test('own subject and task are saved', async () => {
  const client = setup([], { subjects: [{ id: id(50), user_id: USER }], tasks: [{ id: id(60), user_id: USER }] })
  await runAction(addBlockAction, client, form({ subjectId: id(50), taskId: id(60) }))
  assert.deepEqual([client.tables.plan_blocks[0].subject_id, client.tables.plan_blocks[0].task_id], [id(50), id(60)])
})

test('an edit changes the whole series and stays on the day being viewed', async () => {
  const client = setup([series()])
  const url = await runAction(updateBlockAction, client, form({ blockId: id(1), title: 'Physics', repeatDays: [String(weekday(TODAY))], viewDate: NEXT_WEEK }))
  assert.equal(url, `/planner?view=timeline&date=${NEXT_WEEK}&notice=block-updated`)
  assert.equal(client.tables.plan_blocks[0].title, 'Physics')
})

test('an edit keeps skipped days that still belong to the series and drops the others', async () => {
  const other = (weekday(TODAY) % 7) + 1
  const client = setup([series({ repeat_days: [weekday(TODAY), other].sort(), skipped_dates: [NEXT_WEEK, addDays(TODAY, 8)] })])
  await runAction(updateBlockAction, client, form({ blockId: id(1), repeatDays: [String(weekday(TODAY))] }))
  assert.deepEqual(client.tables.plan_blocks[0].skipped_dates, [NEXT_WEEK])
  await runAction(updateBlockAction, client, form({ blockId: id(1) }))
  assert.deepEqual([client.tables.plan_blocks[0].repeat_days, client.tables.plan_blocks[0].skipped_dates], [null, []])
})

test('one day is skipped and the series goes on', async () => {
  const client = setup([series({ skipped_dates: [TODAY] })])
  assert.equal(await runAction(skipBlockDayAction, client, { blockId: id(1), date: NEXT_WEEK }), `/planner?view=timeline&date=${NEXT_WEEK}&notice=block-skipped`)
  assert.deepEqual(client.tables.plan_blocks[0].skipped_dates, [TODAY, NEXT_WEEK])
  assert.equal(client.tables.plan_blocks.length, 1)
})

test('skipping the same day twice records it once', async () => {
  const client = setup([series({ skipped_dates: [NEXT_WEEK] })])
  assert.equal(notice(await runAction(skipBlockDayAction, client, { blockId: id(1), date: NEXT_WEEK })), 'block-skipped')
  assert.deepEqual(writes(client), [])
})

test('only a day of a series can be skipped, up to the limit', async () => {
  const cases = [
    [series({ repeat_days: null }), TODAY, 'record-not-found'],
    [series(), addDays(TODAY, 1), 'record-not-found'],
    [series(), 'soon', 'record-not-found'],
    [series({ skipped_dates: Array.from({ length: 400 }, (_, n) => addDays('2020-01-01', n)) }), TODAY, 'save-failed'],
  ]
  for (const [row, date, expected] of cases) {
    const client = setup([row])
    assert.equal(notice(await runAction(skipBlockDayAction, client, { blockId: id(1), date })), expected)
    assert.deepEqual(writes(client), [])
  }
})

test('two skips at the same time are both kept', async () => {
  const client = setup([series()])
  const from = client.from.bind(client)
  let raced = false
  client.from = (table) => {
    const query = from(table)
    const update = query.update.bind(query)
    query.update = (values) => {
      if (!raced) {
        raced = true
        Object.assign(client.tables.plan_blocks[0], { skipped_dates: [TODAY], updated_at: '2026-12-02T00:00:00Z' })
      }
      return update(values)
    }
    return query
  }
  assert.equal(notice(await runAction(skipBlockDayAction, client, { blockId: id(1), date: NEXT_WEEK })), 'block-skipped')
  assert.deepEqual(client.tables.plan_blocks[0].skipped_dates, [TODAY, NEXT_WEEK])
})

test('a skipped day can be put back', async () => {
  const client = setup([series({ skipped_dates: [TODAY, NEXT_WEEK] })])
  assert.equal(await runAction(restoreBlockDayAction, client, { blockId: id(1), date: NEXT_WEEK }), `/planner?view=timeline&date=${NEXT_WEEK}&notice=block-updated`)
  assert.deepEqual(client.tables.plan_blocks[0].skipped_dates, [TODAY])
})

test('deleting needs the confirmation and removes only that block', async () => {
  const client = setup([series(), series({ id: id(2) })])
  assert.equal(notice(await runAction(deleteBlockAction, client, { blockId: id(1), viewDate: TODAY })), 'delete-confirm')
  assert.equal(client.tables.plan_blocks.length, 2)
  assert.equal(await runAction(deleteBlockAction, client, { blockId: id(1), viewDate: TODAY, confirm: 'delete' }), '/planner?view=timeline&notice=block-deleted')
  assert.deepEqual(client.tables.plan_blocks.map((row) => row.id), [id(2)])
})

const EXISTING = [
  ['updateBlockAction', updateBlockAction, form({ blockId: id(1) })],
  ['skipBlockDayAction', skipBlockDayAction, { blockId: id(1), date: TODAY }],
  ['restoreBlockDayAction', restoreBlockDayAction, { blockId: id(1), date: TODAY }],
  ['deleteBlockAction', deleteBlockAction, { blockId: id(1), viewDate: TODAY, confirm: 'delete' }],
]

for (const [name, action, fields] of EXISTING) {
  test(`${name}: a block of another user is not found and stays unchanged`, async () => {
    const row = series({ user_id: 'someone-else' })
    const client = setup([structuredClone(row)])
    assert.equal(notice(await runAction(action, client, fields)), 'record-not-found')
    assert.deepEqual(client.tables.plan_blocks, [row])
    assert.equal(notice(await runAction(action, client, { ...fields, blockId: 'x' })), 'record-not-found')
  })
}

for (const [name, action, fields] of [['addBlockAction', addBlockAction, form()], ...EXISTING]) {
  test(`${name}: failures are reported and a failed profile read saves nothing`, async () => {
    const skipped = name.startsWith('restore') ? [TODAY] : []
    const broken = setup([series({ skipped_dates: skipped })])
    broken.fail({ table: 'plan_blocks' })
    assert.equal(notice(await runAction(action, broken, fields)), 'save-failed')

    const client = setup([series({ skipped_dates: skipped })])
    client.fail({ table: 'profiles' })
    assert.equal(notice(await runAction(action, client, fields)), 'save-failed')
    assert.deepEqual(writes(client), [])
  })
}
