import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyAuth, decideRoute, safeNextPath } from '../lib/supabase/route-decision.ts'

const user = { id: 'user-1' }

test('only an answer from the sign-in service counts as signed out', () => {
  assert.equal(classifyAuth(user, null), 'signed-in')
  assert.equal(classifyAuth(null, null), 'signed-out')
  for (const error of [
    { name: 'AuthSessionMissingError', status: 400 },
    { name: 'AuthApiError', status: 401 },
    { name: 'AuthApiError', status: 403 },
    { name: 'AuthApiError', status: 400 },
  ]) assert.equal(classifyAuth(null, error), 'signed-out', JSON.stringify(error))
  for (const error of [
    { name: 'AuthRetryableFetchError', status: 0 },
    { name: 'AuthRetryableFetchError', status: 502 },
    { name: 'AuthApiError', status: 500 },
    { name: 'AuthApiError', status: 429 },
    { name: 'AuthUnknownError' },
    new TypeError('fetch failed'),
  ]) assert.equal(classifyAuth(null, error), 'unavailable', JSON.stringify(error))
})

const PRIVATE = ['/tasks', '/welcomes', '/welcome/extra', '/settings/export', '/library/import', '/loginx', '/sign-up/extra', '/authx', '/anything']
const PUBLIC = ['/login', '/sign-up', '/sign-up-success', '/forgot-password', '/update-password', '/privacy', '/delete-account', '/auth/callback', '/auth/error']

test('a private page is never let through without a confirmed user', () => {
  for (const pathname of PRIVATE) {
    assert.equal(decideRoute('signed-out', pathname, '').type, 'redirect', pathname)
    assert.equal(decideRoute('unavailable', pathname, '').type, 'unavailable', pathname)
    assert.equal(decideRoute('signed-in', pathname, '').type, 'pass', pathname)
  }
})

test('public pages stay open when signed out or when sign-in is unreachable', () => {
  for (const pathname of PUBLIC) {
    assert.equal(decideRoute('signed-out', pathname, '').type, 'pass', pathname)
    assert.equal(decideRoute('unavailable', pathname, '').type, 'pass', pathname)
  }
})

test('the front address shows the landing page only to visitors who are known to be signed out', () => {
  for (const method of ['GET', 'HEAD']) {
    assert.deepEqual(decideRoute('signed-out', '/', '', method), { type: 'landing' })
    assert.deepEqual(decideRoute('signed-out', '/', '?notice=task-added', method), { type: 'landing' })
    assert.deepEqual(decideRoute('signed-in', '/', '', method), { type: 'pass' })
    assert.deepEqual(decideRoute('unavailable', '/', '', method), { type: 'unavailable' })
  }
})

test('a form sent from Home after the session ended goes to login, not to the landing page', () => {
  assert.deepEqual(decideRoute('signed-out', '/', '', 'POST'), { type: 'redirect', location: '/login' })
  assert.deepEqual(decideRoute('unavailable', '/', '', 'POST'), { type: 'unavailable' })
})

test('the landing page has one address', () => {
  for (const auth of ['signed-in', 'signed-out', 'unavailable']) assert.deepEqual(decideRoute(auth, '/welcome', '?next=/tasks'), { type: 'redirect', location: '/' })
})

test('the wanted page is carried to the login page', () => {
  const location = (pathname, search = '') => decideRoute('signed-out', pathname, search).location
  assert.equal(location('/tasks'), '/login?next=%2Ftasks')
  assert.equal(location('/tasks', '?view=done&notice=task-created&_rsc=abc'), '/login?next=%2Ftasks%3Fview%3Ddone')
  assert.equal(location('/tasks', '?notice=x'), '/login?next=%2Ftasks')
  assert.equal(location('/settings/export'), '/login?next=%2Fsettings')
  assert.equal(location('/settings/calendar/return', '?code=secret'), '/login?next=%2Fsettings')
})

test('a signed-in user leaves the login page for the wanted page', () => {
  assert.deepEqual(decideRoute('signed-in', '/login', '?next=%2Fgoals'), { type: 'redirect', location: '/goals' })
  assert.deepEqual(decideRoute('signed-in', '/login', '?next=https://evil.example'), { type: 'redirect', location: '/' })
  assert.deepEqual(decideRoute('signed-in', '/sign-up', ''), { type: 'redirect', location: '/' })
  assert.equal(decideRoute('signed-in', '/update-password', '').type, 'pass')
})

test('next accepts only paths inside LifeOS', () => {
  for (const good of ['/tasks', '/tasks?view=done', '/quests/abc#notes', '/planner?date=2026-12-22']) assert.equal(safeNextPath(good), good)
  for (const bad of [
    null, undefined, 42, '', 'tasks', 'https://evil.example', '//evil.example', '///evil.example', '/\\evil.example', '\\\\evil.example',
    '/\t/evil.example', '/\n/evil.example', '/%0d%0aSet-Cookie:x\r\n', 'javascript:alert(1)', '/..//evil.example', '/./\\evil', '/a/..//evil.example',
    '/login', '/login?next=/login', '/sign-up', '/auth/callback?code=x', '/update-password', '/welcome', `/${'a'.repeat(600)}`, ' /tasks',
  ]) assert.equal(safeNextPath(bad), '/', JSON.stringify(bad))
})
