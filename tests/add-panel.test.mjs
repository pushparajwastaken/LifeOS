import assert from 'node:assert/strict'
import test from 'node:test'
import { addPanelOpen } from '../features/pillars/add-panel-open.ts'

test('create forms stay folded after a normal visit or a success', () => {
  assert.equal(addPanelOpen(null), false)
  assert.equal(addPanelOpen(undefined), false)
  assert.equal(addPanelOpen({ tone: 'info' }), false)
})

test('create forms open when the last submit failed, so the error is visible', () => {
  assert.equal(addPanelOpen({ tone: 'error' }), true)
})

test('create forms open when there is nothing yet', () => {
  assert.equal(addPanelOpen(undefined, true), true)
  assert.equal(addPanelOpen({ tone: 'info' }, true), true)
})
