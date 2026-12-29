import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SESSION_TYPES } from '../features/learning/learning-domain.ts'
import { normalize, splitStatements, stripComments } from './helpers/sql-statements.mjs'

const read = (name) => splitStatements(stripComments(readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'))).map(normalize)
const study = read('20261229100000_study_features.sql')
const sharing = read('20261229110000_sharing_and_rankings.sql')
const all = [...study, ...sharing]

const tables = all.flatMap((statement) => /^create table public\.(\w+)/.exec(statement)?.[1] ?? [])
const functions = all.flatMap((statement) => {
  const match = /^create (?:or replace )?function public\.(\w+)\(/.exec(statement)
  return match ? [{ name: match[1], text: statement }] : []
})
const grants = all.filter((statement) => statement.startsWith('grant '))
const callable = new Set(grants.flatMap((statement) => /^grant execute on function public\.(\w+)\(.* to authenticated$/.exec(statement)?.[1] ?? []))

// Helpers that clients must not call: they return account ids or only make sense inside the other functions.
const INTERNAL = ['lifeos_focus_seconds', 'lifeos_focus_totals', 'lifeos_learning_session_guard', 'lifeos_period_start']

test('the two migrations create the expected tables', () => {
  assert.deepEqual([...tables].sort(), ['exams', 'focus_records', 'focus_timers', 'group_invites', 'group_members', 'plan_blocks', 'public_profiles', 'study_groups'])
})

test('every new table is owner-only and protected from truncate', () => {
  for (const table of tables) {
    assert.ok(all.includes(`alter table public.${table} enable row level security`), `${table}: row level security`)
    const policies = all.filter((statement) => statement.startsWith('create policy') && statement.includes(` on public.${table} `))
    assert.deepEqual(policies, [`create policy lifeos_${table}_owner_access on public.${table} for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)`], table)
    assert.ok(all.includes(`create trigger lifeos_no_truncate before truncate on public.${table} for each statement execute function public.lifeos_reject_truncate()`), `${table}: truncate`)
    assert.ok(all.some((statement) => /^revoke all on table .* from anon, authenticated$/.test(statement) && new RegExp(`public\\.${table}\\b`).test(statement)), `${table}: default grants removed`)
  }
})

test('timers, timed focus and groups can only be read by clients', () => {
  const rights = (table) => grants.filter((statement) => statement.includes(` on table public.${table} `)).map((statement) => statement.slice('grant '.length, statement.indexOf(' on table')).replaceAll(' ', ''))
  for (const table of ['focus_timers', 'focus_records', 'study_groups', 'group_members', 'group_invites']) assert.deepEqual(rights(table), ['select'], table)
  for (const table of ['plan_blocks', 'exams']) assert.deepEqual(rights(table), ['select,insert,update,delete'], table)
  // The profile id is chosen by the database and the owner cannot change.
  assert.deepEqual(rights('public_profiles'), ['select', 'insert(user_id,public_name,on_leaderboard,show_subject)', 'update(public_name,on_leaderboard,show_subject)'])
  assert.ok(grants.every((statement) => statement.endsWith(' to authenticated')), 'nothing is granted to signed-out visitors')
})

test('functions with raised rights pin the search path, check the caller and refuse signed-out visitors', () => {
  const definers = functions.filter(({ text }) => text.includes(' security definer '))
  assert.equal(definers.length, 16)
  for (const { name, text } of functions) assert.match(text, / set search_path = '' /, name)
  for (const { name, text } of definers) {
    assert.match(text, /\(select auth\.uid\(\)\)/, `${name} must work from the signed-in user`)
    assert.ok(callable.has(name), name)
  }
  for (const { name } of functions) {
    const from = INTERNAL.includes(name) ? 'public, anon, authenticated' : 'public, anon'
    assert.ok(all.some((statement) => statement.startsWith(`revoke all on function public.${name}(`) && statement.endsWith(` from ${from}`)), `${name}: revoked from ${from}`)
  }
  assert.deepEqual([...callable].sort(), definers.map(({ name }) => name).sort(), 'only the checked functions can be called')
})

test('functions that read other people return no account id', () => {
  for (const { name, text } of functions.filter((entry) => callable.has(entry.name))) {
    const returned = /returns table \(([^)]*)\)/.exec(text)?.[1] ?? ''
    assert.doesNotMatch(returned, /user_id|email/, name)
  }
})

test('timer session types match the learning log', () => {
  const timers = study.find((statement) => statement.startsWith('create table public.focus_timers'))
  const types = /check \(session_type in \(([^)]*)\)\)/.exec(timers)[1].split(',').map((value) => value.trim().replaceAll("'", ''))
  assert.deepEqual(types, [...SESSION_TYPES])
})
