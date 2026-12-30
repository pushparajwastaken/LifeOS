// Sends the phone's edits in the order they were made, then reads the server's data. No React Native imports.
//
// Two edits of the same field: the newer one wins and the other is kept for the user. Different fields are merged.
// Every step can be repeated, because an answer can be lost after the server has saved.
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/paging'
import { SCHEMA, keyOf, type Edit, type Kept, type Row, type Store } from './store'

export type SyncResult = { state: 'done' } | { state: 'offline' } | { state: 'signed-out' }
type Options = {
  store: Store
  remote: SupabaseClient
  newId: () => string
  /** Server time minus phone time, in milliseconds, so a wrong phone clock doesn't decide which edit is newer. */
  clockOffset?: () => number
}
type Failure = { code?: string; message?: string }
type Answer = { data: unknown; error: Failure | null; status: number }

const TABLES = Object.keys(SCHEMA)
const MAX_ROWS = 100_000
const AT_ONCE = 6

class Stopped extends Error {
  readonly state: 'offline' | 'signed-out'
  constructor(state: 'offline' | 'signed-out') {
    super(state)
    this.state = state
  }
}

const columnsOf = (table: string) => Object.entries(SCHEMA[table].columns).filter(([, column]) => !column.generated).map(([name]) => name).join(',')

/** JSON with its keys in order: the database doesn't keep the order they were written in. */
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, item]) => [name, plain(item)]))
  return value ?? null
}

export function sameValue(table: string, column: string, a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == null && b == null
  const { type } = SCHEMA[table].columns[column]
  if (type.startsWith('timestamp')) return Date.parse(String(a)) === Date.parse(String(b))
  if (type === 'integer' || type.startsWith('numeric')) return Number(a) === Number(b)
  return JSON.stringify(plain(a)) === JSON.stringify(plain(b))
}

export function createSync({ store, remote, newId, clockOffset = () => 0 }: Options) {
  let running: Promise<SyncResult> | null = null

  /** The answer's data, or null when the server refused this edit for good. Anything temporary stops the sync. */
  async function ask(request: PromiseLike<unknown>): Promise<{ refused: Failure | null; data: unknown }> {
    let answer: Answer
    try {
      answer = (await request) as Answer
    } catch {
      throw new Stopped('offline')
    }
    if (!answer.error) return { refused: null, data: answer.data }
    if (answer.status === 401) throw new Stopped('signed-out')
    if (!answer.status || answer.status === 408 || answer.status === 429 || answer.status >= 500) throw new Stopped('offline')
    return { refused: answer.error, data: null }
  }

  const keyFilter = (edit: Edit): Row => Object.fromEntries(SCHEMA[edit.table].key.map((column, index) => [column, edit.key.split('|')[index]]))

  async function readServerRow(edit: Edit): Promise<Row | null> {
    let query = remote.from(edit.table).select(columnsOf(edit.table))
    for (const [column, value] of Object.entries(keyFilter(edit))) query = query.eq(column, value as string)
    const { refused, data } = await ask(query.maybeSingle())
    // Nobody's edit is at fault when a plain read is refused, so nothing is dropped.
    if (refused) throw new Stopped('offline')
    return data as Row | null
  }

  const addRow = (table: string, row: Row) => ask(remote.from(table).upsert(row, { onConflict: SCHEMA[table].key.join(','), ignoreDuplicates: true }))

  const kept = (edit: Edit, reason: Kept['reason'], values: Row): Kept => ({ id: newId(), at: edit.at, table: edit.table, key: edit.key, reason, values })

  /** Takes sent edits, one for each row, off the list. Later edits of the same rows now start from what the server holds. */
  function finishAll(sent: ReadonlyArray<{ edit: Edit; server: Row | null }>, keep: Kept[] = []): Promise<void> {
    return store.change(() => {
      const rows = new Map(sent.map((item) => [`${item.edit.table}/${item.edit.key}`, item]))
      const add = store.edits.flatMap((other): Edit[] => {
        const found = rows.get(`${other.table}/${other.key}`)
        if (!found?.server || found.edit.id === other.id || other.kind === 'insert') return []
        const { edit, server } = found
        return [{
          ...other,
          base: other.kind === 'delete' ? { ...server } : { ...other.base, ...Object.fromEntries(Object.keys(edit.values).filter((name) => name in other.base).map((name) => [name, server![name] ?? null])) },
        }]
      })
      return { result: undefined, add, remove: sent.map(({ edit }) => edit.id), keep }
    })
  }
  const finish = (edit: Edit, server: Row | null, keep?: Kept[]) => finishAll([{ edit, server }], keep)

  /** What changed on the server since the phone last saw the row. */
  const changedSince = (edit: Edit, server: Row) =>
    Object.keys(server).filter((name) => !['field_times', 'updated_at'].includes(name) && name in edit.base && !sameValue(edit.table, name, server[name], edit.base[name]))

  /** The next edits that can go in one request: new rows of one table, or deleted rows of one table. */
  function nextGroup(): Edit[] {
    const [first] = store.edits
    if (!first || first.kind === 'update' || (first.kind === 'delete' && SCHEMA[first.table].key.length > 1)) return []
    const group: Edit[] = []
    let size = 0
    for (const edit of store.edits) {
      size += JSON.stringify(edit.values).length
      if (edit.kind !== first.kind || edit.table !== first.table || group.length >= (first.kind === 'insert' ? 200 : 100) || (group.length > 0 && size > 500_000)) break
      group.push(edit)
    }
    return group.length > 1 ? group : []
  }

  /** Sends a group. Edits that need a closer look stay on the list and are sent one by one. */
  async function sendGroup(group: Edit[]): Promise<void> {
    const [{ table, kind }] = group
    const key = SCHEMA[table].key
    if (kind === 'insert') {
      const { refused } = await ask(remote.from(table).upsert(group.map(({ values }) => values), { onConflict: key.join(','), ignoreDuplicates: true }))
      if (!refused) await finishAll(group.map((edit) => ({ edit, server: edit.values })))
      return
    }
    const { refused, data } = await ask(remote.from(table).select(columnsOf(table)).in(key[0], group.map((edit) => edit.key)))
    if (refused) return
    const servers = new Map((data as unknown as Row[]).map((row) => [keyOf(table, row), row]))
    const same = group.filter((edit) => { const server = servers.get(edit.key); return server && changedSince(edit, server).length === 0 })
    if (same.length > 0 && (await ask(remote.from(table).delete().in(key[0], same.map((edit) => edit.key)))).refused) return
    const gone = group.filter((edit) => !servers.has(edit.key))
    await finishAll([...same.map((edit) => ({ edit, server: servers.get(edit.key)! })), ...gone.map((edit) => ({ edit, server: null }))])
  }

  /** When the edit was made, by the server's clock. */
  const madeAt = (edit: Edit) => Date.parse(edit.at) + clockOffset()

  /** True when any of these fields was edited later on the server. Fields without a time of their own use the row's. */
  const newerOnServer = (edit: Edit, server: Row, names: string[]) => names.some((name) => {
    const time = (server.field_times as Record<string, string> | null | undefined)?.[name] ?? server.updated_at
    return time != null && Date.parse(String(time)) > madeAt(edit)
  })

  /** True when the edit is dealt with; false when the row changed in between and it must be looked at again. */
  async function send(edit: Edit): Promise<boolean> {
    if (edit.kind === 'insert') {
      const { refused } = await addRow(edit.table, edit.values)
      await finish(edit, refused ? null : edit.values, refused ? [kept(edit, 'refused', edit.values)] : [])
      return true
    }

    const server = await readServerRow(edit)
    if (!server) {
      // The whole record is kept, not only the edited fields, so it can be brought back.
      await finish(edit, null, edit.kind === 'update' ? [kept(edit, 'deleted-elsewhere', { ...store.get(edit.table, edit.key), ...edit.values })] : [])
      return true
    }

    if (edit.kind === 'delete') {
      const names = changedSince(edit, server)
      const changed = names.length > 0
      // The newer edit wins, so the record stays. The user is told, because they expect it to be gone.
      if (newerOnServer(edit, server, names)) {
        await finish(edit, server, [kept(edit, 'newer-elsewhere', {})])
        return true
      }
      let query = remote.from(edit.table).delete()
      for (const [column, value] of Object.entries(keyFilter(edit))) query = query.eq(column, value as string)
      const { refused } = await ask(query)
      await finish(edit, server, refused ? [kept(edit, 'refused', {})] : changed ? [kept(edit, 'replaced', server)] : [])
      return true
    }

    const names = Object.keys(edit.values)
    if (edit.next) return sendCompletion(edit, server)
    const clashes = names.filter((name) => !sameValue(edit.table, name, server[name], edit.base[name]) && !sameValue(edit.table, name, server[name], edit.values[name]))
    // An edit is kept whole: half of one, such as a completion time without its status, could make no sense.
    if (newerOnServer(edit, server, clashes)) {
      await finish(edit, server, [kept(edit, 'newer-elsewhere', edit.values)])
      return true
    }
    const replaced = clashes.length > 0 ? [kept(edit, 'replaced', Object.fromEntries(clashes.map((name) => [name, server[name] ?? null])))] : []
    if (names.every((name) => sameValue(edit.table, name, server[name], edit.values[name]))) {
      await finish(edit, server)
      return true
    }
    const { refused, data } = await patch(edit, server)
    if (refused) {
      await finish(edit, server, [kept(edit, 'refused', edit.values)])
      return true
    }
    if (!data) return false
    await finish(edit, data as Row, replaced)
    return true
  }

  /** Changes the row only if it is still the one that was read, and says when each field was edited. */
  function patch(edit: Edit, server: Row) {
    const time = new Date(madeAt(edit)).toISOString()
    const times = 'field_times' in SCHEMA[edit.table].columns
      ? { field_times: { ...(server.field_times as Row | null), ...Object.fromEntries(Object.keys(edit.values).map((name) => [name, time])) } }
      : {}
    let query = remote.from(edit.table).update({ ...edit.values, ...times })
    for (const [column, value] of Object.entries(keyFilter(edit))) query = query.eq(column, value as string)
    if (server.updated_at != null) query = query.eq('updated_at', server.updated_at as string)
    return ask(query.select(columnsOf(edit.table)).maybeSingle())
  }

  /**
   * A completed repeating task. The next task has an id from the phone and is added first, so a lost answer can't
   * lose it or add it twice. If the task was already completed elsewhere, that side made the next one.
   */
  async function sendCompletion(edit: Edit, server: Row): Promise<boolean> {
    const next = edit.next!
    const dropNext = async () => { await ask(remote.from('tasks').delete().eq('id', next.id as string).eq('status', 'todo')) }
    if (server.status === 'done' && sameValue('tasks', 'completed_at', server.completed_at, edit.values.completed_at)) {
      await addRow('tasks', next)
      await finish(edit, server)
      return true
    }
    if (server.status !== 'todo' && server.status !== 'in_progress') {
      await dropNext()
      await finish(edit, server)
      return true
    }
    const added = await addRow('tasks', next)
    if (added.refused) {
      await finish(edit, server, [kept(edit, 'refused', edit.values)])
      return true
    }
    const { refused, data } = await patch(edit, server)
    if (refused) {
      await dropNext()
      await finish(edit, server, [kept(edit, 'refused', edit.values)])
      return true
    }
    if (!data) return false
    await finish(edit, data as Row)
    return true
  }

  async function push(): Promise<void> {
    const looked = new Set<string>()
    for (let edit = store.edits[0]; edit; edit = store.edits[0]) {
      // What is left of a group goes one by one.
      const group = looked.has(edit.id) ? [] : nextGroup()
      if (group.length > 0) {
        for (const { id } of group) looked.add(id)
        await sendGroup(group)
        continue
      }
      let settled = false
      for (let attempt = 0; attempt < 5 && !settled; attempt += 1) settled = await send(edit)
      // Something keeps changing this row. Nothing is lost: the next sync tries again.
      if (!settled) throw new Stopped('offline')
    }
  }

  async function pull(): Promise<void> {
    const found = new Map<string, Row[]>()
    const waiting = [...TABLES]
    const readNext = async (): Promise<void> => {
      for (let table = waiting.shift(); table; table = waiting.shift()) {
        const name = table
        const { refused, data } = await ask(fetchAllRows(() => remote.from(name).select(columnsOf(name)), { max: MAX_ROWS, key: SCHEMA[name].key })
          .then(({ data: rows, error, truncated }) => {
            if (truncated) throw new Error('Too many rows.')
            // A failed page has no status of its own, except for an ended session.
            return { data: rows, error, status: (error as Failure | null)?.code === 'no_session' ? 401 : error ? 503 : 200 }
          }))
        if (refused) throw new Stopped('offline')
        found.set(name, data as Row[])
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, readNext))

    // Applied in one step, so a screen never shows half of an update.
    await store.change((draft) => {
      const pending = new Map<string, Edit[]>()
      for (const edit of store.edits) {
        const id = `${edit.table}/${edit.key}`
        pending.set(id, [...(pending.get(id) ?? []), edit])
        if (edit.next) pending.set(`tasks/${edit.next.id}`, pending.get(`tasks/${edit.next.id}`) ?? [])
      }
      for (const [table, rows] of found) {
        const seen = new Set<string>()
        for (const server of rows) {
          const key = keyOf(table, server)
          seen.add(key)
          // Edits made while this was loading stay on top.
          const edits = pending.get(`${table}/${key}`) ?? []
          if (edits.some(({ kind }) => kind === 'delete')) continue
          const row = Object.assign({}, server, ...edits.map(({ values }) => values)) as Row
          const old = draft.get(table, key)
          if (!old || Object.keys(row).some((name) => JSON.stringify(row[name]) !== JSON.stringify(old[name]))) draft.set(table, key, row)
        }
        for (const row of draft.rows(table)) {
          const key = keyOf(table, row)
          if (!seen.has(key) && !pending.has(`${table}/${key}`)) draft.set(table, key, null)
        }
      }
      return { result: undefined }
    })
  }

  return {
    /** One sync at a time; a second call waits for the first. */
    run(): Promise<SyncResult> {
      running ??= push().then(pull).then((): SyncResult => ({ state: 'done' }), (error: unknown): SyncResult => {
        if (error instanceof Stopped) return { state: error.state }
        throw error
      }).finally(() => { running = null })
      return running
    },
  }
}
