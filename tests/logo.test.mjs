import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the logo on the pages has the same shapes as the browser icon', () => {
  const shapes = (source) => [...source.matchAll(/<path d="[^>]*?\/>/g)].map(([shape]) => shape)
  const icon = shapes(read('public/icon.svg'))
  assert.equal(icon.length, 4)
  assert.deepEqual(shapes(read('components/layout/logo.tsx')), icon)
})
