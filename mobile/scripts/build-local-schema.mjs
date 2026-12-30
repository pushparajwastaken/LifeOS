// Writes src/offline/schema.json: the tables, keys, defaults and links the phone's own copy of the data needs.
// It runs the website's migrations in an in-memory Postgres and reads the result, so nothing is typed in twice.
//   node scripts/build-local-schema.mjs
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { buildNeonSchema } from '../../scripts/build-neon-schema.mjs'

/** What Neon provides before the LifeOS schema is loaded. */
export const NEON_SETUP = `
create schema neon_auth;
create table neon_auth."user" (id uuid primary key default gen_random_uuid(), email text);
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create role anonymous nologin;
create role authenticated nologin;
grant usage on schema auth, public to authenticated;
`

export async function createDatabase() {
  const database = new PGlite()
  await database.exec(NEON_SETUP)
  await database.exec(buildNeonSchema())
  return database
}

const COLUMNS = `
select c.relname as "table", a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as required,
  a.attgenerated <> '' as generated, pg_get_expr(d.adbin, d.adrelid) as "default"
from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
where n.nspname = 'public' and c.relkind = 'r' order by c.relname, a.attnum`

const CONSTRAINTS = `
select k.conname as name, k.contype as kind, c.relname as "table", f.relname as target, k.confdeltype as on_delete,
  (select array_agg(a.attname::text order by x.i) from unnest(k.conkey) with ordinality x(n, i) join pg_attribute a on a.attrelid = k.conrelid and a.attnum = x.n) as columns,
  (select array_agg(a.attname::text order by x.i) from unnest(k.confkey) with ordinality x(n, i) join pg_attribute a on a.attrelid = k.confrelid and a.attnum = x.n) as target_columns,
  (select array_agg(a.attname::text) from unnest(k.confdelsetcols) x(n) join pg_attribute a on a.attrelid = k.conrelid and a.attnum = x.n) as cleared,
  pg_get_constraintdef(k.oid) as definition
from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace left join pg_class f on f.oid = k.confrelid
where n.nspname = 'public' order by c.relname, k.conname`

const UNIQUE_INDEXES = `
select c.relname as "table", i.relname as name, pg_get_indexdef(x.indexrelid) as definition
from pg_index x join pg_class i on i.oid = x.indexrelid join pg_class c on c.oid = x.indrelid join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and x.indisunique and not exists (select 1 from pg_constraint k where k.conindid = x.indexrelid) order by 1, 2`

const DELETE_RULES = { a: 'restrict', r: 'restrict', c: 'cascade', n: 'set-null', d: 'restrict' }

export async function readSchema(database) {
  const [columns, constraints, indexes] = await Promise.all([COLUMNS, CONSTRAINTS, UNIQUE_INDEXES].map(async (sql) => (await database.query(sql)).rows))
  const tables = {}
  for (const { table, name, type, required, generated, default: fallback } of columns) {
    tables[table] ??= { columns: {}, key: [], unique: [], links: [], checks: [] }
    tables[table].columns[name] = { type, ...(required && { required }), ...(generated && { generated }), ...(fallback && !generated && { default: fallback }) }
  }
  for (const { name, kind, table, target, on_delete, columns: own, target_columns, cleared, definition } of constraints) {
    if (kind === 'p') tables[table].key = own
    if (kind === 'u') tables[table].unique.push(own)
    if (kind === 'c') tables[table].checks.push(definition)
    if (kind === 'f') tables[table].links.push({ name, columns: own, target, targetColumns: target_columns, onDelete: DELETE_RULES[on_delete], ...(cleared && { cleared }) })
  }
  return { tables, partialUnique: indexes }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const schema = await readSchema(await createDatabase())
  writeFileSync(new URL('../src/offline/schema.json', import.meta.url), `${JSON.stringify(schema, null, 1)}\n`)
  console.log(`${Object.keys(schema.tables).length} tables written.`)
}
