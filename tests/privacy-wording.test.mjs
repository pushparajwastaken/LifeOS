import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('no page promises that nobody else can see anything, now that sharing exists', () => {
  // The landing page is checked separately: features/landing is not part of this list.
  const files = ['app', 'features/auth'].flatMap((dir) => readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).map((name) => `${dir}/${name.replaceAll('\\', '/')}`)).filter((file) => /\.tsx?$/.test(file))
  assert.ok(files.length > 50)
  for (const file of files) assert.doesNotMatch(read(file), /private to your account|private LifeOS|private place|other users cannot|only you can see/i, file)
})

test('signing in and signing up say that sharing is a choice', () => {
  const page = read('features/auth/components/auth-page.tsx')
  for (const mode of ['login', "'sign-up'"]) assert.match(new RegExp(`${mode}: \\{[^}]*\\}`).exec(page)[0], /unless you choose to share/, mode)
})
