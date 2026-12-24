import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addedLink,
  formatDueDate,
  isOpenShortcut,
  readQuickAdd,
  readTaskTitle,
} from '../features/quick-add/quick-add-domain.ts'

// 2026-12-22 is a Tuesday.
const TODAY = '2026-12-22'
const read = (text) => readTaskTitle(text, TODAY)

test('today, tomorrow and ISO dates at the end of a title are understood', () => {
  assert.deepEqual(read('Buy milk today'), { title: 'Buy milk', due: { date: '2026-12-22', phrase: 'today' } })
  assert.deepEqual(read('Buy milk Tomorrow  '), { title: 'Buy milk', due: { date: '2026-12-23', phrase: 'Tomorrow' } })
  assert.deepEqual(read('File taxes 2027-01-31'), { title: 'File taxes', due: { date: '2027-01-31', phrase: '2027-01-31' } })
})

test('tomorrow crosses month and year ends', () => {
  assert.equal(readTaskTitle('x tomorrow', '2026-12-31').due.date, '2027-01-01')
  assert.equal(readTaskTitle('x tomorrow', '2028-02-28').due.date, '2028-02-29')
})

test('a weekday means the next one after today', () => {
  assert.equal(read('Gym wednesday').due.date, '2026-12-23')
  assert.equal(read('Gym MONDAY').due.date, '2026-12-28')
  assert.equal(read('Gym tuesday').due.date, '2026-12-29')
})

test('a joining word before the date goes with the date', () => {
  assert.deepEqual(read('Call mum on friday'), { title: 'Call mum', due: { date: '2026-12-25', phrase: 'on friday' } })
  assert.equal(read('Essay due by friday').title, 'Essay')
  assert.equal(read('Report by 2027-01-04').title, 'Report')
})

test('text that is not a plain date at the end is left alone', () => {
  for (const title of [
    'today', 'on friday', 'Plan today properly', 'Read Fridays', 'Fix 2026-02-30', 'Fix 26-12-22', 'v2026-12-22',
    'Dinner next friday', 'Notes from last monday', 'Bins every tuesday', 'Lunch this friday', 'Call sat', '',
  ]) {
    assert.deepEqual(read(title), { title: title.trim(), due: null }, title)
  }
})

test('without a known date, nothing is read from the title', () => {
  assert.deepEqual(readTaskTitle('Buy milk today', null), { title: 'Buy milk today', due: null })
})

test('the understood date is spelled out, and a past date says so', () => {
  assert.equal(formatDueDate('2026-12-22', TODAY), 'today, Tuesday 22 December 2026')
  assert.equal(formatDueDate('2026-12-23', TODAY), 'tomorrow, Wednesday 23 December 2026')
  assert.equal(formatDueDate('2026-12-28', TODAY), 'Monday 28 December 2026')
  assert.equal(formatDueDate('2026-12-01', TODAY), 'Tuesday 1 December 2026 (in the past)')
})

const key = (over) => ({ key: 'k', code: 'KeyK', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...over })

test('Ctrl+K opens on Windows and Linux, Cmd+K on a Mac', () => {
  assert.equal(isOpenShortcut(key({ ctrlKey: true }), false), true)
  assert.equal(isOpenShortcut(key({ metaKey: true }), true), true)
  assert.equal(isOpenShortcut(key({ ctrlKey: true, key: 'K' }), false), true)
  // Ctrl+K deletes to the end of the line in Mac text fields.
  assert.equal(isOpenShortcut(key({ ctrlKey: true }), true), false)
  assert.equal(isOpenShortcut(key({ metaKey: true }), false), false)
})

test('the shortcut works on non-Latin keyboards but not for other combinations', () => {
  assert.equal(isOpenShortcut(key({ ctrlKey: true, key: 'л' }), false), true)
  assert.equal(isOpenShortcut(key({ ctrlKey: true, key: 't' }), false), false)
  for (const over of [{}, { ctrlKey: true, shiftKey: true }, { ctrlKey: true, altKey: true }, { ctrlKey: true, repeat: true }, { ctrlKey: true, key: 'j', code: 'KeyJ' }]) {
    assert.equal(isOpenShortcut(key(over), false), false)
  }
})

test('a task is validated by the task rules', () => {
  const ok = readQuickAdd({ kind: 'task', title: ' Buy milk ', dueDate: '2026-12-23' })
  assert.equal(ok.ok, true)
  assert.equal(ok.kind, 'task')
  assert.equal(ok.data.title, 'Buy milk')
  assert.equal(ok.data.dueDate, '2026-12-23')
  assert.equal(ok.data.priority, 'medium')
  assert.deepEqual(readQuickAdd({ kind: 'task', title: '  ', dueDate: '' }), { ok: false, field: 'title', message: 'Enter a title.' })
  assert.deepEqual(readQuickAdd({ kind: 'task', title: 'x'.repeat(201), dueDate: '' }), { ok: false, field: 'title', message: 'Keep the title to 200 characters or fewer.' })
  assert.equal(readQuickAdd({ kind: 'task', title: 'a', dueDate: '2026-02-30' }).field, 'dueDate')
})

test('a note needs a title and defaults to an idea', () => {
  const ok = readQuickAdd({ kind: 'note', title: 'A', body: 'x\r\ny' })
  assert.deepEqual(ok.data, { title: 'A', noteType: 'idea', body: 'x\ny', sourceUrl: null })
  assert.deepEqual(readQuickAdd({ kind: 'note', title: '', body: 'text' }), { ok: false, field: 'title', message: 'Enter a title.' })
})

test('a learning session needs a topic, a length, a date and a time', () => {
  const base = { kind: 'session', topic: 'Rust', sessionType: 'practice', durationMinutes: '45', date: '2026-12-22', time: '09:30' }
  const ok = readQuickAdd(base)
  assert.equal(ok.data.durationMinutes, 45)
  assert.equal(ok.data.questId, null)
  assert.deepEqual(readQuickAdd({ ...base, topic: ' ' }), { ok: false, field: 'topic', message: 'Enter a topic.' })
  for (const durationMinutes of ['', '0', '1441', '1.5', 'abc']) {
    assert.deepEqual(readQuickAdd({ ...base, durationMinutes }), { ok: false, field: 'durationMinutes', message: 'Enter whole minutes from 1 to 1440.' })
  }
  assert.equal(readQuickAdd({ ...base, date: '' }).field, 'date')
  assert.equal(readQuickAdd({ ...base, time: '' }).field, 'time')
})

test('a link must be a web address', () => {
  const ok = readQuickAdd({ kind: 'link', url: ' https://www.example.com/a?utm_source=x ', title: '' })
  assert.equal(ok.data.title, null)
  assert.equal(ok.canonical.canonical, 'https://example.com/a')
  assert.deepEqual(readQuickAdd({ kind: 'link', url: '', title: '' }), { ok: false, field: 'url', message: 'Enter a link.' })
  assert.equal(readQuickAdd({ kind: 'link', url: 'example.com', title: '' }).message, 'Enter a full link, starting with https://.')
  assert.equal(readQuickAdd({ kind: 'link', url: 'javascript:alert(1)', title: '' }).message, 'Only http and https links can be saved.')
})

test('anything else sent to the server is refused', () => {
  for (const bad of [null, 'x', {}, { kind: 'habit' }, { kind: 'task', title: 5 }, { kind: 'task', title: { a: 1 } }]) {
    assert.equal(readQuickAdd(bad).ok, false)
  }
})

test('the confirmation links to what was added', () => {
  const id = '7b1f7c7e-8f4b-4c39-9a51-0d2f3a4b5c6d'
  assert.equal(addedLink('note', id, 'x'), `/knowledge/${id}`)
  assert.equal(addedLink('link', id, 'x'), `/library/${id}`)
  assert.equal(addedLink('session', id, 'x'), '/learning')
  assert.equal(addedLink('task', id, 'Buy milk'), '/tasks?q=Buy+milk')
})
