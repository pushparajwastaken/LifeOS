import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { normalize, splitStatements, stripComments } from './helpers/sql-statements.mjs'

const DIR = new URL('../supabase/migrations/', import.meta.url)
const NAME = '20261222110000_rls_initplan.sql'
const read = (file) => stripComments(readFileSync(new URL(file, DIR), 'utf8').replace(/\r\n/g, '\n'))
const files = readdirSync(DIR).filter((file) => file.endsWith('.sql'))
const earlier = files.filter((file) => file < NAME)

/** Every policy the earlier migrations leave behind: name -> { table, using, check }. */
function existingPolicies() {
  const policies = new Map()
  for (const statement of earlier.flatMap((file) => splitStatements(read(file)).map(normalize))) {
    const created = /^create policy (\w+) on public\.(\w+) for all to authenticated using \((.*)\) with check \((.*)\)$/.exec(statement)
    if (created) policies.set(created[1], { table: created[2], using: created[3].trim(), check: created[4].trim() })
    else if (statement.startsWith('create policy')) assert.fail(`unexpected policy shape: ${statement}`)
    if (statement.startsWith('do $policies$')) {
      const [, using, check] = /'create policy %i on public\.%i for all to authenticated using \((.*?)\) with check \((.*?)\)'/.exec(statement)
      const tables = /foreach table_name in array array\[(.*?)\]/.exec(statement)[1]
      for (const [, table] of tables.matchAll(/'(\w+)'/g)) policies.set(`lifeos_${table}_owner_access`, { table, using, check })
    }
  }
  return policies
}

const existing = existingPolicies()
const load = () => splitStatements(read(NAME)).map(normalize)
const alters = () => load().slice(1).map((statement) => {
  const match = /^alter policy (\w+) on public\.(\w+) using \((.*)\) with check \((.*)\)$/.exec(statement)
  assert.ok(match, `not a policy rewrite: ${statement}`)
  return { name: match[1], table: match[2], using: match[3].trim(), check: match[4].trim() }
})

test('the earlier migrations are read completely', () => {
  assert.equal(existing.size, 51)
  assert.ok(existing.has('habit_calendar_events_owner_access') && existing.has('lifeos_profiles_owner_access'))
})

test('every existing policy is rewritten exactly once and nothing else changes', () => {
  const names = alters().map(({ name }) => name)
  assert.equal(new Set(names).size, names.length)
  assert.deepEqual([...names].sort(), [...existing.keys()].sort())
})

test('each rewrite is the old rule with auth.uid() read once per query', () => {
  for (const { name, table, using, check } of alters()) {
    const before = existing.get(name)
    assert.equal(table, before.table, name)
    assert.equal(using, before.using.replaceAll('auth.uid()', '(select auth.uid())'), name)
    assert.equal(check, before.check.replaceAll('auth.uid()', '(select auth.uid())'), name)
  }
})

test('the preconditions are read-only and name every policy', () => {
  const [body] = load()
  assert.match(body, /^do \$preconditions\$ .* \$preconditions\$$/)
  for (const word of ['insert ', 'update ', 'delete ', 'drop ', 'alter ', 'create ', 'grant ', 'revoke ', 'truncate ']) assert.ok(!body.includes(word), word)
  const listed = [...body.matchAll(/'(\w+_owner_access)'/g)].map((match) => match[1])
  assert.deepEqual(listed.sort(), [...existing.keys()].sort())
})

test('later migrations keep the once-per-query form', () => {
  for (const file of files.filter((name) => name > NAME)) {
    for (const statement of splitStatements(read(file)).map(normalize).filter((text) => /(create|alter) policy/.test(text))) {
      assert.doesNotMatch(statement.replaceAll('(select auth.uid())', ''), /auth\.uid\(\)/, file)
    }
  }
})
