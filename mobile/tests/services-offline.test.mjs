// Every page of the website reads through a service. Each must answer from the phone's data without an error.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { USER, phone } from './helpers/local.mjs'

const FEATURES = new URL('../../features/', import.meta.url)
// The Google connection needs the website's server.
const SERVER_ONLY = ['calendar/calendar-service.ts', 'calendar/calendar-actions.ts']
const files = readdirSync(FEATURES, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => /-(service|actions|server|connections)\.ts$/.test(name) && !SERVER_ONLY.includes(name))

test('every service and action loads outside the website', async () => {
  assert.ok(files.length > 35)
  const failed = []
  for (const file of files) await load(`../features/${file}`).catch((error) => failed.push(`${file}: ${error.message.split('\n')[0]}`))
  assert.deepEqual(failed, [])
})

test('reads that take a client and a user work on an empty phone', async () => {
  const { client } = await phone()
  const results = []
  for (const file of files.filter((name) => name.endsWith('-service.ts'))) {
    const module = await load(`../features/${file}`)
    const source = readFileSync(new URL(file, FEATURES), 'utf8')
    for (const [name, read] of Object.entries(module)) {
      const signature = new RegExp(`export async function ${name}\\(([^)]*)\\)`).exec(source)?.[1].replace(/\s+/g, ' ')
      if (signature) results.push(`${file} ${name}(${signature})`)
      if (signature && /^supabase: \w+, userId: string,? ?$/.test(signature)) {
        const value = await read(client, USER)
        assert.notEqual(value?.hasLoadError, true, name)
      }
    }
  }
  if (process.env.SHOW_READS) console.log(results.join('\n'))
})
