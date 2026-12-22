import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'

const { finisher, safeReturnPath, isUuid } = await load('features/pillars/pillar-actions-kit.ts')
const ID = '11111111-1111-4111-8111-111111111111'

test('a notice is added to the path, its query and its anchor', async () => {
  const finish = finisher('/tasks', '/')
  const url = (...args) => runAction(async () => finish(...args), null, {})
  assert.equal(await url('/tasks', 'saved'), '/tasks?notice=saved')
  assert.equal(await url('/tasks?view=done', 'saved', '#list'), '/tasks?view=done&notice=saved#list')
})

test('a return path must be a record page in an allowed section', () => {
  const back = (value) => safeReturnPath(value, ['quests', 'library'], '/learning')
  assert.equal(back(`/quests/${ID}`), `/quests/${ID}`)
  assert.equal(back(`/library/${ID}`), `/library/${ID}`)
  for (const bad of ['', '/', '/quests', `/goals/${ID}`, `//quests/${ID}`, `/quests/${ID}/x`, `/quests/${ID}?a=b`, `/quests/${'-'.repeat(36)}`, `https://evil.example/quests/${ID}`]) assert.equal(back(bad), '/learning', bad)
})

test('isUuid', () => {
  assert.equal(isUuid(ID), true)
  for (const bad of ['', 'x', `${ID}0`, null, 5]) assert.equal(isUuid(bad), false)
})

test('action files do not redefine the shared helpers', () => {
  const features = new URL('../features/', import.meta.url)
  for (const file of readdirSync(features, { recursive: true }).filter((name) => name.endsWith('-actions.ts') && !name.startsWith('calendar') && !name.startsWith('quick-add'))) {
    const source = readFileSync(new URL(file.replaceAll('\\', '/'), features), 'utf8')
    assert.doesNotMatch(source, /typeof value === 'string' \? value : ''|auth\.getUser\(\)|\[0-9a-f\]\{8\}|[?&]notice=\$\{/, file)
  }
})
