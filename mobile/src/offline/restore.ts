// Describes the versions that lost to another edit, and puts one back when the user asks. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { SCHEMA, type Kept, type Row, type Store } from './store'

export type KeptVersion = { id: string; at: string; title: string; reason: string; fields: Array<{ name: string; value: string }>; canRestore: boolean }

const REASONS: Record<Kept['reason'], string> = {
  'newer-elsewhere': 'A newer change made somewhere else was used instead.',
  replaced: 'Your newer change on this phone replaced this version.',
  'deleted-elsewhere': 'You changed this, but it was deleted somewhere else.',
  refused: 'LifeOS could not accept this change.',
}
const KINDS: Record<string, string> = { dsa_logs: 'DSA log', knowledge_notes: 'Note', knowledge_tags: 'Tag', profiles: 'Profile' }
const BOOKKEEPING = ['user_id', 'created_at', 'updated_at', 'field_times']

const words = (name: string) => { const text = name.replaceAll('_', ' '); return text[0].toUpperCase() + text.slice(1) }
const kindOf = (table: string) => KINDS[table] ?? words(table.replace(/ies$/, 'y').replace(/s$/, ''))

function shown(type: string, value: unknown): string {
  if (value == null || value === '') return 'Empty'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (type.startsWith('timestamp')) return new Date(String(value)).toLocaleString()
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

export function describeKept(store: Store, { id, at, table, key, reason, values }: Kept): KeptVersion {
  const row = store.get(table, key)
  const { columns } = SCHEMA[table]
  const name = [row, values].flatMap((from) => [from?.title, from?.name, from?.topic]).find((text) => typeof text === 'string' && text.trim())
  const fields = Object.keys(values)
    .filter((column) => column in columns && !BOOKKEEPING.includes(column) && columns[column].type !== 'uuid' && (values[column] != null || row !== null))
    .map((column) => ({ name: words(column), value: shown(columns[column].type, values[column]) }))
  // A deletion that lost has no version of its own: the record is still there.
  const deletion = Object.keys(values).length === 0
  return {
    id, at, fields,
    title: name ? `${kindOf(table)}: ${String(name)}` : kindOf(table),
    reason: deletion ? (reason === 'refused' ? 'You deleted this, but LifeOS could not delete it.' : 'You deleted this, but it was changed later somewhere else, so it was kept.') : REASONS[reason],
    canRestore: !deletion,
  }
}

export const forgetKept = (store: Store, id: string): Promise<void> => store.change(() => ({ result: undefined, remove: [id] }))

/** Saves the kept version as a new edit, so it is the newest one everywhere. False when it no longer fits the data. */
export async function restoreKept(store: Store, client: SupabaseClient, id: string): Promise<boolean> {
  const item = store.kept.find((version) => version.id === id)
  if (!item) return true
  const { table, key, values } = item
  const row = store.get(table, key)
  const own = SCHEMA[table].key
  const again: Row = Object.fromEntries(Object.entries(values).filter(([name]) => name in SCHEMA[table].columns && !['updated_at', 'field_times'].includes(name) && !(row && own.includes(name))))
  let error: unknown
  if (row) {
    let query = client.from(table).update(again)
    own.forEach((column, index) => { query = query.eq(column, key.split('|')[index]) })
    error = (await query).error
  } else {
    error = (await client.from(table).insert(again)).error
  }
  if (error) return false
  await forgetKept(store, id)
  return true
}
