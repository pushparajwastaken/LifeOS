import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalize, splitStatements, stripComments } from './helpers/sql-statements.mjs'

const read = (name) => splitStatements(stripComments(readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'))).map(normalize)
const statements = read('20261230090000_subject_links.sql')
const [preconditions, ...changes] = statements
const isFunction = (statement) => /^create (or replace )?function /.test(statement)

test('the migration stops before changing anything it does not expect', () => {
  assert.match(preconditions, /^do \$preconditions\$/)
  assert.match(preconditions, /table_name in \('tasks', 'knowledge_notes'\) and column_name = 'subject_id'/)
  // Replacing a function that is missing would create it, callable by everyone.
  assert.match(preconditions, /to_regprocedure\('public\.lifeos_complete_repeating_task\(uuid, timestamptz, timestamptz\)'\) is null/)
})

test('to-dos and notes get an optional subject of the same owner, cleared when the subject is deleted', () => {
  const expected = ['tasks', 'knowledge_notes'].flatMap((table) => [
    `alter table public.${table} add column subject_id uuid`,
    `alter table public.${table} add constraint ${table}_subject_owner_fk foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)`,
    `create index ${table}_subject_owner_idx on public.${table} (subject_id, user_id)`,
  ])
  assert.deepEqual(changes.filter((statement) => !isFunction(statement)), expected, 'and nothing else: no grants, no policies')
})

test('the next occurrence keeps the subject, and the function is otherwise unchanged', () => {
  const [replaced, ...others] = changes.filter(isFunction)
  assert.equal(others.length, 0)
  const original = read('20261222100000_complete_repeating_task.sql').find(isFunction)
  const expected = original
    .replace('create function', 'create or replace function')
    .replace('recurrence, status, due_at)', 'recurrence, subject_id, status, due_at)')
    .replace("completed.recurrence, 'todo'", "completed.recurrence, completed.subject_id, 'todo'")
  assert.equal(replaced, expected)
})
