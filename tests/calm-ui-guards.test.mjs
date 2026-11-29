import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const quests = read('features/quests/quests.module.css')
// Only the calm-UI override block decides these rules.
const calm = quests.slice(quests.indexOf('/* ---- Calm UI (2026-11-30)'))
const rule = (css, selector) => {
  const found = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel]) => sel.split(',').map((s) => s.trim()).includes(selector))
  return found.map(([, , body]) => body).join(';')
}

test('page titles are not lowercased, because detail pages put the user\'s own title there', () => {
  assert.doesNotMatch(rule(calm, '.hero h1'), /text-transform:\s*lowercase/)
  assert.match(rule(calm, '.hero h1'), /overflow-wrap:\s*anywhere/)
})

test('user descriptions in the header are not clipped', () => {
  assert.doesNotMatch(rule(calm, '.heroCopy'), /line-clamp/)
  assert.match(rule(calm, '.heroCopy'), /overflow-wrap:\s*anywhere/)
})

test('user text inside lowercased chrome keeps its case', () => {
  assert.match(rule(quests, '.keepCase'), /text-transform:\s*none/)
  assert.match(read('features/notes/components/note-connections-panel.tsx'), /className=\{styles\.keepCase\}[^>]*>\{tag\.name\}/)
  assert.match(read('features/planner/components/daily-planner.tsx'), /className=\{`\$\{styles\.subtleLink\} \$\{styles\.keepCase\}`\}>\{quest\.title\}/)
})

test('no link jumps to a folded add panel that stays closed', () => {
  for (const [file, id] of [['features/notes/components/note-overview.tsx', 'create-note'], ['features/quests/components/quest-overview.tsx', 'create-quest'], ['features/resources/components/library-overview.tsx', 'add-resource']]) {
    assert.doesNotMatch(read(file), new RegExp(`href="#${id}"`), file)
  }
})

test('home strikes through only habits that were completed', () => {
  const panels = read('features/dashboard/components/dashboard-panels.tsx')
  assert.match(panels, /const logged = isLoggedHabit\(log\)/)
})
