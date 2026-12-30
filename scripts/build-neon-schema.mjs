// Prints the whole LifeOS schema for an empty Neon database, built from supabase/migrations (the source of truth):
//   node scripts/build-neon-schema.mjs > .local/neon-schema.sql
// Turn on Neon Auth and the Data API first: they create neon_auth.user, auth.uid() and the two API roles.
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const folder = new URL('../supabase/migrations/', import.meta.url)
/** Only restricts lifeos_handle_new_user(), which Neon does not get: the app creates the profile at sign-in. */
const SKIPPED = '20261126090000_revoke_handle_new_user_execute.sql'
const LEGACY = ['rabbit_holes', 'rabbit_hole_resources', 'rabbit_hole_experiments', 'study_sessions']

function cut(sql, pattern, what) {
  if (!pattern.test(sql)) throw new Error(`The core migration no longer contains ${what}.`)
  return sql.replace(pattern, '')
}

export function buildNeonSchema() {
  const files = readdirSync(folder).filter((name) => name.endsWith('.sql') && name !== SKIPPED).sort()
  const parts = files.map((name) => {
    let sql = readFileSync(new URL(name, folder), 'utf8').replace(/\r\n/g, '\n')
    if (name.endsWith('_lifeos_core.sql')) {
      sql = cut(sql, /create function public\.lifeos_handle_new_user\(\)[\s\S]*?\n\$\$;\n/, 'the new-user function')
      sql = cut(sql, /do \$auth_profile_trigger\$[\s\S]*?\n\$auth_profile_trigger\$;\n/, 'the new-user trigger')
    }
    sql = sql
      .replace(/references auth\.users ?\(id\)/g, 'references neon_auth."user" (id)')
      .replace(/delete from auth\.users\b/g, 'delete from neon_auth."user"')
      .replace(/^(revoke [^;]*?\bfrom [^;]*?)\banon\b/gm, '$1anonymous')
    return `-- ${name}\n${sql.trim()}\n`
  })
  // Supabase's default privileges gave signed-in users the four legacy tables, so Neon needs it spelled out.
  const tables = LEGACY.map((name) => `public.${name}`).join(', ')
  parts.push(`-- Legacy tables\nrevoke all on table ${tables} from anonymous, authenticated;\ngrant select, insert, update, delete on table ${tables} to authenticated;\n`)
  parts.push('grant usage on schema public to authenticated;\n')
  parts.push(`-- Nothing may be readable without row-level security.
do $check$
declare
  open_tables text;
begin
  select string_agg(c.relname, ', ') into open_tables
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if open_tables is not null then
    raise exception 'Row-level security is off on: %', open_tables;
  end if;
end
$check$;
`)
  return `begin;\n\n${parts.join('\n')}\ncommit;\n`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(buildNeonSchema())
