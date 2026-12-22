import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import {
  SEARCH_LIMITS,
  SEARCH_SOURCES,
  buildSections,
  cleanSearchText,
  createLatestRunner,
  defaultOptionId,
  failedSourcesMessage,
  likePattern,
  moveActive,
  recordHref,
  searchPages,
  toHits,
} from '../features/search/search-domain.ts'
import { parseTaskFilters } from '../features/tasks/task-domain.ts'

const ID = '7b1f7c7e-8f4b-4c39-9a51-0d2f3a4b5c6d'
const source = (type) => SEARCH_SOURCES.find((entry) => entry.type === type)
const LINKS = [
  { label: 'overview', href: '/' },
  { label: 'tasks', href: '/tasks' },
  { label: 'knowledge vault', href: '/knowledge' },
  { label: 'weekly review', href: '/reviews' },
]

test('search text is trimmed, collapsed, stripped of control characters and capped', () => {
  assert.equal(cleanSearchText('  read \t\n  more\u0000 '), 'read more')
  assert.equal(cleanSearchText('   '), '')
  assert.equal(cleanSearchText('x'.repeat(500)).length, SEARCH_LIMITS.query)
  assert.equal(cleanSearchText(null), '')
  assert.equal(cleanSearchText({ q: 1 }), '')
})

test('capping never cuts an emoji in half', () => {
  const cleaned = cleanSearchText(`${'x'.repeat(SEARCH_LIMITS.query - 1)}😀`)
  assert.equal(cleaned, 'x'.repeat(SEARCH_LIMITS.query - 1))
})

test('LIKE wildcards are literal, and the API star wildcard matches one character only', () => {
  assert.equal(likePattern('50%_a\\b'), '%50\\%\\_a\\\\b%')
  // The Supabase API reads * as %, and it cannot be escaped.
  assert.equal(likePattern('a*b'), '%a_b%')
})

test('sources use tables and columns that exist in the migrations', () => {
  const dir = new URL('../supabase/migrations/', import.meta.url)
  const sql = readdirSync(dir).map((name) => readFileSync(new URL(name, dir), 'utf8').replace(/\r\n/g, '\n')).join('\n')
  assert.deepEqual(SEARCH_SOURCES.map((entry) => entry.type), ['task', 'habit', 'goal', 'quest', 'note', 'resource', 'book', 'project', 'subject'])
  for (const entry of SEARCH_SOURCES) {
    const table = new RegExp(`create table public\\.${entry.table} \\(([\\s\\S]*?)\\n\\);`).exec(sql)
    assert.ok(table, entry.table)
    for (const column of ['id', 'user_id', 'updated_at', entry.titleColumn, entry.detailColumn].filter(Boolean)) {
      assert.match(table[1], new RegExp(`\\n\\s*${column}\\s`), `${entry.table}.${column}`)
    }
  }
})

test('each record type links to its own page', () => {
  assert.equal(recordHref('habit', ID, 'x', null), `/habits/${ID}`)
  assert.equal(recordHref('goal', ID, 'x', null), `/goals/${ID}`)
  assert.equal(recordHref('quest', ID, 'x', null), `/quests/${ID}`)
  assert.equal(recordHref('note', ID, 'x', null), `/knowledge/${ID}`)
  assert.equal(recordHref('resource', ID, 'x', null), `/library/${ID}`)
  assert.equal(recordHref('book', ID, 'x', null), `/intellectual/books/${ID}`)
  assert.equal(recordHref('project', ID, 'x', null), `/professional/${ID}`)
  assert.equal(recordHref('subject', ID, 'x', null), `/academic/${ID}`)
})

test('a task links to the Tasks page filtered to its title, in the view that shows it', () => {
  const filters = (title, status) => {
    const url = new URL(recordHref('task', ID, title, status), 'https://x.test')
    assert.equal(url.pathname, '/tasks')
    return parseTaskFilters(Object.fromEntries(url.searchParams))
  }
  assert.deepEqual(filters('Pay 50% & rent #2', 'todo'), { view: 'open', pillar: null, query: 'Pay 50% & rent #2' })
  assert.equal(filters('a', 'in_progress').view, 'open')
  assert.equal(filters('a', 'done').view, 'done')
  assert.equal(filters('a', 'cancelled').view, 'cancelled')
})

test('a long task title is shortened to a filter that still matches it', () => {
  const title = `${'y'.repeat(99)}😀 and the rest of a long title`
  const query = new URL(recordHref('task', ID, title, 'todo'), 'https://x.test').searchParams.get('q')
  assert.ok(query.length <= 100)
  assert.ok(title.includes(query))
})

test('hits are ranked exact, start, word start, then anywhere, and limited', () => {
  const rows = ['Unread mail', 'To read later', 'Read', 'Reading list'].map((title, i) => ({ id: `${i}`, title, status: 'todo' }))
  const result = toHits(source('task'), rows, 'read')
  assert.deepEqual(result.items.map((item) => item.title), ['Read', 'Reading list', 'To read later', 'Unread mail'])
  assert.equal(result.more, false)
  const many = Array.from({ length: SEARCH_LIMITS.perType + 1 }, (_, i) => ({ id: `${i}`, name: `Run ${i}`, active: true }))
  const limited = toHits(source('habit'), many, 'run')
  assert.equal(limited.items.length, SEARCH_LIMITS.perType)
  assert.equal(limited.more, true)
})

test('hits carry a readable detail', () => {
  assert.equal(toHits(source('task'), [{ id: ID, title: 'a', status: 'in_progress' }], 'a').items[0].detail, 'In progress')
  assert.equal(toHits(source('habit'), [{ id: ID, name: 'a', active: false }], 'a').items[0].detail, 'Archived')
  assert.equal(toHits(source('habit'), [{ id: ID, name: 'a', active: true }], 'a').items[0].detail, null)
  assert.equal(toHits(source('book'), [{ id: ID, title: 'a', author: 'Le Guin' }], 'a').items[0].detail, 'Le Guin')
  assert.equal(toHits(source('subject'), [{ id: ID, name: 'a' }], 'a').items[0].detail, null)
})

test('a star in the search only matches a real star', () => {
  const rows = [{ id: '1', title: 'a*b', status: 'todo' }, { id: '2', title: 'axb', status: 'todo' }]
  assert.deepEqual(toHits(source('task'), rows, 'a*b').items.map((item) => item.id), ['1'])
})

test('pages match by name or by an everyday word for them', () => {
  assert.deepEqual(searchPages('REVIEW', LINKS).map((page) => page.href), ['/reviews'])
  assert.deepEqual(searchPages('notes', LINKS).map((page) => page.href), ['/knowledge'])
  assert.deepEqual(searchPages('home', LINKS).map((page) => page.href), ['/'])
  // Only the whole word counts, so a partial word never puts a page above the user's own items.
  assert.deepEqual(searchPages('note', LINKS), [])
  assert.deepEqual(searchPages('ash', LINKS), [])
  assert.equal(searchPages('review', LINKS)[0].title, 'Weekly review')
  assert.equal(searchPages('', LINKS).length, LINKS.length)
})

const response = (query, sources) => ({ query, sources })
const hit = (type, id, title) => ({ type, id, title, detail: null, href: recordHref(type, id, title, 'todo') })

test('results are grouped by type in a fixed order, with adding last', () => {
  const sections = buildSections('ta', LINKS, response('ta', [
    { type: 'goal', items: [hit('goal', '2', 'Start')], more: false, failed: false },
    { type: 'task', items: [hit('task', '1', 'Tax')], more: true, failed: false },
    { type: 'habit', items: [], more: false, failed: false },
  ]))
  assert.deepEqual(sections.map((section) => section.id), ['page', 'task', 'goal', 'add'])
  assert.deepEqual(sections.map((section) => section.label), ['Pages', 'Tasks', 'Goals', 'Add'])
  assert.equal(sections[1].more, true)
  const ids = sections.flatMap((section) => section.options.map((option) => option.id))
  assert.equal(new Set(ids).size, ids.length)
})

test('results for an earlier query are only kept where they still match', () => {
  const old = response('re', [{ type: 'task', items: [hit('task', '1', 'Read'), hit('task', '2', 'Repair')], more: false, failed: false }])
  const tasks = buildSections('rea', LINKS, old).find((section) => section.id === 'task')
  assert.deepEqual(tasks.options.map((option) => option.title), ['Read'])
  assert.equal(buildSections('zzz', LINKS, old).some((section) => section.id === 'task'), false)
})

test('with no search text, adding comes first and every page is listed', () => {
  const sections = buildSections('', LINKS, null)
  assert.deepEqual(sections.map((section) => section.id), ['add', 'page'])
  assert.deepEqual(sections[0].options.map((option) => option.addKind), ['task', 'note', 'session', 'link'])
})

test('a typed link offers saving it first; other text does not offer a link', () => {
  const add = (query) => buildSections(query, LINKS, null).find((section) => section.id === 'add').options.map((option) => option.addKind)
  assert.deepEqual(add('https://example.com/a'), ['link', 'task', 'note', 'session'])
  assert.deepEqual(add('milk'), ['task', 'note', 'session'])
  assert.deepEqual(add('javascript:alert(1)'), ['task', 'note', 'session'])
})

test('Enter goes to the first result, and to adding only once searching has finished', () => {
  const found = buildSections('tasks', LINKS, null)
  assert.equal(defaultOptionId(found, true), found[0].options[0].id)
  const none = buildSections('milk', LINKS, null)
  assert.equal(defaultOptionId(none, true), null)
  assert.equal(defaultOptionId(none, false), none[0].options[0].id)
})

test('arrow keys move through results and wrap', () => {
  const ids = ['a', 'b', 'c']
  assert.equal(moveActive(ids, 'a', 'ArrowDown'), 'b')
  assert.equal(moveActive(ids, 'c', 'ArrowDown'), 'a')
  assert.equal(moveActive(ids, 'a', 'ArrowUp'), 'c')
  assert.equal(moveActive(ids, null, 'ArrowDown'), 'a')
  assert.equal(moveActive(ids, null, 'ArrowUp'), 'c')
  assert.equal(moveActive([], null, 'ArrowDown'), null)
})

test('failed sources are named', () => {
  const part = (type, failed) => ({ type, items: [], more: false, failed })
  assert.equal(failedSourcesMessage(response('a', [part('task', false)])), null)
  assert.equal(failedSourcesMessage(response('a', [part('task', true), part('goal', false)])), 'Could not search tasks. Matches there may be missing.')
  assert.equal(failedSourcesMessage(response('a', [part('task', true), part('goal', true), part('quest', true)])), 'Could not search tasks, goals and side quests. Matches there may be missing.')
})

test('only the latest search is sent while one is running, and older answers are dropped', async () => {
  const sent = []
  const answers = []
  const runner = createLatestRunner(
    (query) => new Promise((resolve, reject) => sent.push({ query, resolve, reject })),
    (answer) => answers.push(answer),
  )
  runner.request('a')
  runner.request('ab')
  runner.request('abc')
  assert.deepEqual(sent.map((call) => call.query), ['a'])
  sent[0].resolve('A')
  await new Promise(setImmediate)
  assert.deepEqual(answers, [])
  assert.deepEqual(sent.map((call) => call.query), ['a', 'abc'])
  sent[1].resolve('ABC')
  await new Promise(setImmediate)
  assert.deepEqual(answers, [{ input: 'abc', ok: true, value: 'ABC' }])
})

test('a failed search is reported, and a cancelled one is not', async () => {
  const answers = []
  const failing = createLatestRunner(() => Promise.reject(new Error('offline')), (answer) => answers.push(answer))
  failing.request('a')
  await new Promise(setImmediate)
  assert.deepEqual(answers, [{ input: 'a', ok: false }])
  failing.request('b')
  failing.cancel()
  await new Promise(setImmediate)
  assert.equal(answers.length, 1)
})
