import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { addPanelOpen } from '../features/pillars/add-panel-open.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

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

test('the folded form opens from a pressable button and works without JavaScript', () => {
  const panel = read('components/ui/add-panel.tsx')
  assert.doesNotMatch(panel, /'use client'/)
  assert.match(panel, /<details[^>]*data-primary=\{primary \|\| undefined\}/)
  assert.match(panel, /<summary className="press"/)
})

test('adding a task is the main action on Tasks, but not on Home, where the current task leads', () => {
  assert.match(read('features/tasks/components/tasks-page.tsx'), /<AddPanel label="Add task"[^>]* primary>/)
  assert.match(read('features/dashboard/components/dashboard-panels.tsx'), /<AddPanel label="Add task" open=\{addOpen\}>/)
})
