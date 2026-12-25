import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const css = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, '')
const page = css('components/layout/page.module.css')
const home = css('features/dashboard/home.module.css')
const tasks = css('features/tasks/tasks.module.css')
const habits = css('features/habits/habit-management.module.css')

const rule = (source, selector) => {
  const found = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.split(',').map((s) => s.trim()).includes(selector))
  assert.ok(found.length > 0, `no rule for ${selector}`)
  return found.map(([, , body]) => body).join(';')
}

// Every place that shows a title or description the user wrote.
const USER_TEXT = [
  ['page title', page, '.hero h1'],
  ['page description', page, '.heroCopy'],
  ['row title', page, '.itemTitle'],
  ['quest and note title', page, '.questRow h3'],
  ['note excerpt and linked quests', page, '.noteRow'],
  ['import file name and linked items', page, '.linkRow'],
  ['habit page title', habits, '.detailHero h1'],
  ['home current task', home, '.nowTitle'],
  ['home row', home, '.rowTitle'],
  ['task row', tasks, '.title'],
  ['task notes', tasks, '.notes'],
]

test('text the user wrote keeps its case', () => {
  for (const [name, source, selector] of USER_TEXT) assert.doesNotMatch(rule(source, selector), /text-transform/, name)
})

test('text the user wrote wraps and is never clipped', () => {
  for (const [name, source, selector] of USER_TEXT) {
    assert.match(rule(source, selector), /overflow-wrap:\s*anywhere/, name)
    assert.doesNotMatch(rule(source, selector), /line-clamp|text-overflow|white-space:\s*nowrap|overflow:\s*hidden/, name)
  }
})

const files = (dir) => readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).map((name) => `${dir}/${name.replaceAll('\\', '/')}`)
const ALL_FILES = ['app', 'components', 'features'].flatMap(files)
const STYLESHEETS = ALL_FILES.filter((file) => file.endsWith('.css'))
const COMPONENTS = ALL_FILES.filter((file) => file.endsWith('.tsx'))

test('no stylesheet changes the case of text', () => {
  assert.ok(STYLESHEETS.length > 5)
  for (const file of STYLESHEETS) assert.doesNotMatch(css(file), /text-transform:\s*(lowercase|uppercase|capitalize)/, file)
})

test('headings are written in sentence case', () => {
  assert.ok(COMPONENTS.length > 50)
  for (const file of COMPONENTS) assert.doesNotMatch(read(file), /<h[1-3](\s[^>]*)?>\s*([a-z]|[A-Z]{2,}\s[A-Z]{2,})/, file)
})

test('every page loads and fails inside the app layout', () => {
  const states = COMPONENTS.filter((file) => /^app\/[^/]+\/(loading|error)\.tsx$/.test(file))
  assert.ok(states.length >= 34)
  for (const file of states) assert.match(read(file), /<AppShell>\s*<Page(Loading|Error) /, file)
})

test('"Try again" on an error screen fetches the page again', () => {
  // Next.js passes both: retry() fetches again, while reset() only redraws the same failed result.
  const screens = COMPONENTS.filter((file) => /^app\/(.+\/)?(global-)?error\.tsx$/.test(file))
  assert.ok(screens.length >= 19)
  for (const file of screens) {
    assert.match(read(file), /\bretry=\{retry\}/, file)
    assert.doesNotMatch(read(file), /\breset\b/, file)
  }
  assert.match(read('components/layout/page-error.tsx'), /onClick=\{\(\) => retry\(\)\}>Try again</)
})

test('no link jumps to a folded add panel that stays closed', () => {
  for (const [file, id] of [['features/notes/components/note-overview.tsx', 'create-note'], ['features/quests/components/quest-overview.tsx', 'create-quest'], ['features/resources/components/library-overview.tsx', 'add-resource']]) {
    assert.doesNotMatch(read(file), new RegExp(`href="#${id}"`), file)
  }
})

test('home strikes through only habits that were completed', () => {
  const panels = read('features/dashboard/components/dashboard-panels.tsx')
  assert.match(panels, /const logged = isLoggedHabit\(log\)/)
  assert.deepEqual(panels.match(/[^{]*styles\.rowTitleDone/g)?.length, 1)
  assert.match(panels, /logged \? ` \$\{styles\.rowTitleDone\}` : ''/)
  assert.match(panels, /return log\?\.status === 'completed' \|\| log\?\.status === 'complete'\s*\}/)
  assert.match(rule(home, '.rowTitleDone'), /line-through/)
  assert.doesNotMatch(rule(home, '.rowTitle'), /line-through/)
})

test('a hard shadow is only for things you can press', () => {
  for (const selector of ['.panel', '.notice', '.addPanelBody', '.createDetails']) assert.doesNotMatch(rule(page, selector), /box-shadow|composes:\s*press/, selector)
  assert.match(css('app/globals.css'), /\.press\s*\{[^}]*box-shadow:\s*var\(--shadow-hard\)/)
})
