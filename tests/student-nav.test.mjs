import assert from 'node:assert/strict'
import test from 'node:test'
import { NAV_GROUPS, SETTINGS_LINK } from '../components/layout/nav-links.ts'
import { LINKED_PAGES, STUDENT_LINKS, studentActiveHref, studentPageLabel } from '../components/layout/student-nav.ts'
import { TOOLS, YOU_SECTIONS, sortTools } from '../features/you/tools-domain.ts'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getToolsInUse } = await load('features/you/you-service.ts')

test('there are four places, in this order', () => {
  assert.deepEqual(STUDENT_LINKS.map(({ label, href }) => [label, href]), [['Today', '/'], ['Calendar', '/calendar'], ['Subjects', '/academic'], ['You', '/you']])
})

test('every page of the classic menu can still be reached', () => {
  const everyPage = [...NAV_GROUPS.flatMap((group) => group.links), SETTINGS_LINK].map((link) => link.href)
  const reachable = new Set([...STUDENT_LINKS, ...YOU_SECTIONS.flatMap((section) => section.links), ...TOOLS].map((link) => link.href).concat(Object.keys(LINKED_PAGES)))
  assert.deepEqual(everyPage.filter((href) => !reachable.has(href)), [])
})

test('each page lights the place it belongs to', () => {
  const cases = {
    '/': '/', '/tasks': '/', '/calendar': '/calendar', '/planner': '/calendar', '/academic': '/academic', '/academic/abc': '/academic',
    '/you': '/you', '/you/tools': '/you', '/goals/abc': '/you', '/settings': '/you', '/habits': '/you', '/people/abc': '/you', '/tasksx': '/you',
  }
  for (const [pathname, href] of Object.entries(cases)) assert.equal(studentActiveHref(pathname), href, pathname)
})

test('the top bar uses the names of this layout', () => {
  const cases = {
    '/': 'Today', '/academic/abc': 'Subjects', '/you': 'You', '/you/tools': 'More tools', '/knowledge': 'Notes', '/physical/workouts/abc': 'Fitness',
    '/tasks': 'All to-dos', '/planner': 'Plan study time', '/learning': 'Study history', '/settings': 'Settings', '/people/abc': 'People',
  }
  for (const [pathname, label] of Object.entries(cases)) assert.equal(studentPageLabel(pathname), label, pathname)
})

test('tools with records come first, and the order stays', () => {
  const { inUse, others } = sortTools(TOOLS, new Set(['/physical', '/goals']))
  assert.deepEqual(inUse.map((tool) => tool.name), ['Goals', 'Fitness'])
  assert.deepEqual(others.map((tool) => tool.name), ['Notes', 'Habits', 'Reading', 'Library', 'Projects', 'Speaking', 'Side quests'])
  assert.deepEqual(sortTools(TOOLS, new Set()).inUse, [])
})

test('a tool is in use when any of its tables has a row of this user', async () => {
  const client = fakeSupabase({ goals: [{ id: '1', user_id: 'user-2' }], sleep_logs: [{ id: '2', user_id: 'user-1' }] })
  assert.deepEqual([...await getToolsInUse(client, 'user-1')], ['/physical'])
})

test('a failed read is reported, so the page can show the plain list', async () => {
  const client = fakeSupabase({ goals: [{ id: '1', user_id: 'user-1' }] })
  client.fail({ table: 'books' })
  await assert.rejects(getToolsInUse(client, 'user-1'))
})
