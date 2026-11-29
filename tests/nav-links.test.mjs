import assert from 'node:assert/strict'
import test from 'node:test'
import { MOBILE_HREFS, NAV_GROUPS, SETTINGS_LINK, groupHasActive, linkIsActive, pageLabel } from '../components/layout/nav-links.ts'

test('mobile bar is unchanged', () => {
  assert.deepEqual([...MOBILE_HREFS, SETTINGS_LINK.href], ['/', '/habits', '/physical', '/goals', '/analytics', '/settings'])
})

test('every page keeps a sidebar link', () => {
  assert.deepEqual(NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href)).sort(), [
    '/', '/academic', '/analytics', '/calendar', '/communication', '/goals', '/habits', '/intellectual',
    '/knowledge', '/learning', '/library', '/physical', '/planner', '/professional', '/quests', '/reviews', '/tasks',
  ])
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

test('active links and lowercase page labels', () => {
  assert.equal(linkIsActive('/', '/'), true)
  assert.equal(linkIsActive('/tasks', '/'), false)
  assert.equal(pageLabel('/'), 'overview')
  assert.equal(pageLabel('/reviews/2026-11-23'), 'weekly review')
  assert.equal(pageLabel('/settings'), 'settings')
  assert.equal(pageLabel('/unknown-page'), 'unknown page')
})

test('all labels are lowercase', () => {
  for (const link of [...NAV_GROUPS.flatMap((group) => group.links), SETTINGS_LINK]) assert.equal(link.label, link.label.toLowerCase())
})
