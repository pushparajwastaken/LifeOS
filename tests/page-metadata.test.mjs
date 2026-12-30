import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { studentPageLabel, studentPages } from '../components/layout/student-nav.ts'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { pageMetadata } = await load('lib/page-metadata.ts')
const academic = { title: 'Academic', description: 'Subjects and exams.' }

const client = (preferences) => {
  const db = fakeSupabase({ profiles: [{ id: 'user-1', display_name: 'Asha', timezone: 'UTC', preferences }] })
  db.auth = { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: {} } }, error: null }) }
  globalThis.__fakeSupabase = db
  return db
}

test('the browser tab uses the name of the layout', async () => {
  client({ layout: 'students' })
  assert.deepEqual(await pageMetadata('/academic', academic)(), { title: { absolute: 'Subjects | LifeOS' }, description: 'Subjects and exams.' })
  assert.deepEqual((await pageMetadata('/', { title: { absolute: 'Home | LifeOS' } })()).title, { absolute: 'Today | LifeOS' })
  client({ layout: 'classic' })
  assert.deepEqual(await pageMetadata('/academic', academic)(), academic)
})

test('a failed read keeps the classic name, and a signed-out visitor is still sent to sign in', async () => {
  client({ layout: 'students' }).fail({ table: 'profiles' })
  assert.deepEqual(await pageMetadata('/academic', academic)(), academic)
  client({ layout: 'students' }).auth.getUser = async () => ({ data: { user: null }, error: null })
  await assert.rejects(pageMetadata('/academic', academic)(), { url: '/login' })
})

test('every page with another name in the simpler layout says so in the tab', () => {
  const wrong = [...new Set(studentPages().map(({ href }) => href))].filter((href) => {
    const source = readFileSync(new URL(`../app${href === '/' ? '' : href}/page.tsx`, import.meta.url), 'utf8')
    const fixedTitle = source.match(/title: '([^']*)'/)?.[1]
    return fixedTitle !== studentPageLabel(href) && !source.includes(`export const generateMetadata = pageMetadata('${href}', {`)
  })
  assert.deepEqual(wrong, [])
})

test('no page has a fixed heading that differs from its name in the simpler layout', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  const headings = [...new Set(studentPages().map(({ href }) => href))].filter((href) => href !== '/').flatMap((href) => {
    const components = [...read(`app${href}/page.tsx`).matchAll(/from '@\/(features\/[\w-]+\/components\/[\w-]+)'/g)]
    return components.flatMap(([, path]) => [...read(`${path}.tsx`).matchAll(/<h1>([^<{]+)<\/h1>/g)].map(([, heading]) => ({ href, heading })))
  })
  assert.ok(headings.length > 0)
  assert.deepEqual(headings.filter(({ href, heading }) => heading !== studentPageLabel(href)), [])
})
