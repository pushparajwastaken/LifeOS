import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load } from './app-modules.mjs'

const { runAction } = await load('src/platform/run-action.ts')

export const names = (fields) => fields.map(({ name }) => name).sort()
export const valuesOf = (fields) => Object.fromEntries(fields.map(({ name, value, kind }) => [name, value ?? (kind === 'many' ? [] : '')]))
/** Runs an action and answers with the notice the website would show. */
export const save = async (action, fields) => (await runAction(action, fields)).notice
/** The names of the fields a person fills in, in the part of a website file between two pieces of text. */
export function websiteFields(file, from = '', to = '\n}\n') {
  const source = readFileSync(new URL(`../../../features/${file}`, import.meta.url), 'utf8')
  const start = source.indexOf(from)
  assert.ok(start >= 0, `${file}: ${from}`)
  const part = source.slice(start, source.indexOf(to, start))
  return [...part.matchAll(/<(?:Input|select|Select|Textarea|input type="checkbox")\b[^>]*? name="(\w+)"/g)].map((match) => match[1]).sort()
}
