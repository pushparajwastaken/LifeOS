import assert from 'node:assert/strict'
import test from 'node:test'
import { NO_OWNER, isSignInPath, ownerLeft, ownerSeen } from '../features/quick-add/command-owner.ts'

const A = 'a@example.com'
const B = 'b@example.com'

test('the dialog starts over when another user appears', () => {
  const first = ownerSeen(NO_OWNER, A)
  assert.notEqual(ownerSeen(first, B).epoch, first.epoch)
})

test('the dialog keeps its text while the same user moves between pages', () => {
  const first = ownerSeen(NO_OWNER, A)
  assert.equal(ownerSeen(first, A), first)
})

test('text typed while the first page still loads is kept once the user is known', () => {
  assert.equal(ownerSeen(NO_OWNER, A).epoch, NO_OWNER.epoch)
})

test('leaving for the sign-in page starts the dialog over, even for the same user', () => {
  const first = ownerSeen(NO_OWNER, A)
  const left = ownerLeft(first)
  assert.notEqual(left.epoch, first.epoch)
  assert.equal(ownerSeen(left, B).epoch, left.epoch)
  assert.equal(ownerSeen(left, A).epoch, left.epoch)
})

test('only the pages that start a session count as leaving', () => {
  assert.ok(isSignInPath('/login'))
  assert.ok(isSignInPath('/sign-up'))
  for (const path of ['/', '/tasks', '/settings', '/login-help']) assert.equal(isSignInPath(path), false, path)
})
