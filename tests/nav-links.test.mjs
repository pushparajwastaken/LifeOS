import assert from 'node:assert/strict'
import test from 'node:test'
import { MOBILE_HREFS, MOBILE_LINKS, MOBILE_MORE_GROUPS, NAV_GROUPS, SETTINGS_LINK, groupHasActive, linkIsActive, pageLabel } from '../components/layout/nav-links.ts'

const EVERY_PAGE = [
  '/', '/academic', '/analytics', '/calendar', '/communication', '/goals', '/groups', '/habits', '/intellectual',
  '/knowledge', '/leaderboard', '/learning', '/library', '/physical', '/planner', '/professional', '/quests', '/reviews', '/tasks',
]

test('the phone bar shows Home, Tasks, Planner and Habits, in that order', () => {
  assert.deepEqual([...MOBILE_HREFS], ['/', '/tasks', '/planner', '/habits'])
  assert.deepEqual(MOBILE_LINKS.map((link) => link.label), ['Home', 'Tasks', 'Planner', 'Habits'])
})

test('the phone bar and its More sheet together reach every page once, settings included', () => {
  const reachable = [...MOBILE_LINKS, ...MOBILE_MORE_GROUPS.flatMap((group) => group.links)].map((link) => link.href)
  assert.deepEqual(reachable.sort(), [...EVERY_PAGE, SETTINGS_LINK.href].sort())
})

test('every page keeps a sidebar link', () => {
  assert.deepEqual(NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href)).sort(), EVERY_PAGE)
})

test('only today is always open', () => {
  assert.deepEqual(NAV_GROUPS.map((group) => [group.id, group.collapsible]), [['today', false], ['pillars', true], ['more', true]])
})

test('a folded group opens for the page you are on, including nested pages', () => {
  const more = NAV_GROUPS.find((group) => group.id === 'more')
  assert.equal(groupHasActive(more, '/goals/abc'), true)
  assert.equal(groupHasActive(more, '/'), false)
  assert.equal(groupHasActive(more, '/goalsx'), false)
})

test('active links and page labels', () => {
  assert.equal(linkIsActive('/', '/'), true)
  assert.equal(linkIsActive('/tasks', '/'), false)
  assert.equal(pageLabel('/'), 'Home')
  assert.equal(pageLabel('/reviews/2026-11-23'), 'Weekly review')
  assert.equal(pageLabel('/settings'), 'Settings')
  assert.equal(pageLabel('/unknown-page'), 'Unknown page')
})

test('all labels are in sentence case', () => {
  for (const { label } of [...NAV_GROUPS, ...NAV_GROUPS.flatMap((group) => group.links), SETTINGS_LINK]) {
    assert.equal(label, label.charAt(0).toUpperCase() + label.slice(1).toLowerCase())
  }
})
