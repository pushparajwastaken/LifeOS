// The phone's own copy of the signed-in user's data, plus the edits still to be sent. No React Native imports.
// Rows are kept in memory and written to disk before a change is reported as saved.
import schemaFile from './schema.json' with { type: 'json' }

export type Row = Record<string, unknown>
export type Link = { name: string; columns: string[]; target: string; targetColumns: string[]; onDelete: string; cleared?: string[] }
export type TableSchema = {
  columns: Record<string, { type: string; required?: boolean; generated?: boolean; default?: string }>
  key: string[]; unique: string[][]; links: Link[]; checks: string[]
}
export const SCHEMA = (schemaFile as unknown as { tables: Record<string, TableSchema> }).tables

/** One edit to send. `base` holds the values it replaced, to notice a change made elsewhere. */
export type Edit = {
  id: string
  at: string
  table: string
  key: string
  kind: 'insert' | 'update' | 'delete'
  values: Row
  base: Row
  /** Set when completing a repeating task: the row added as its next occurrence. */
  next?: Row
}
/** A version that lost to another edit, or that the server refused. The user can look at it and restore it. */
export type Kept = { id: string; at: string; table: string; key: string; reason: 'newer-elsewhere' | 'replaced' | 'deleted-elsewhere' | 'refused'; values: Row }
export type Stored = { table: string; key: string; row: Row | null }
export type Disk = {
  load(): Promise<{ rows: Array<{ table: string; key: string; row: Row }>; edits: Edit[]; kept: Kept[] }>
  /** Saves everything together or nothing. An edit whose id is already saved is replaced in its place. */
  save(changes: { rows: Stored[]; edits: Edit[]; removed: string[]; kept: Kept[] }): Promise<void>
}

export class DataError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export const keyOf = (table: string, row: Row): string => SCHEMA[table].key.map((column) => String(row[column])).join('|')
/** The values of these columns as one text, or null when any is empty. */
export const linkedKey = (row: Row, columns: readonly string[]): string | null => (columns.some((column) => row[column] == null) ? null : JSON.stringify(columns.map((column) => row[column])))
/** Links to the account itself. The phone holds one account, so there is nothing to check. */
const isAccountLink = (link: Link) => !(link.target in SCHEMA)

/** A group of changes that is applied, and saved, as one. */
export class Draft {
  readonly changed = new Map<string, Stored>()
  private readonly store: Store
  /** Keys of rows by the values of some columns, so saving many rows doesn't compare each with every other. */
  private readonly indexes = new Map<string, Array<{ columns: readonly string[]; keys: Map<string, Set<string>> }>>()
  constructor(store: Store) { this.store = store }

  /** The keys of the rows with these values. An empty value matches nothing, as in the database. */
  find(table: string, columns: readonly string[], value: string | null): ReadonlySet<string> {
    if (value === null) return new Set()
    let indexes = this.indexes.get(table)
    if (!indexes) this.indexes.set(table, (indexes = []))
    let index = indexes.find((other) => other.columns.join() === columns.join())
    if (!index) {
      index = { columns, keys: new Map() }
      for (const row of this.rows(table)) Draft.note(index, keyOf(table, row), row)
      indexes.push(index)
    }
    return index.keys.get(value) ?? new Set()
  }

  private static note({ columns, keys }: { columns: readonly string[]; keys: Map<string, Set<string>> }, key: string, row: Row): void {
    const value = linkedKey(row, columns)
    if (value === null) return
    const same = keys.get(value)
    if (same) same.add(key)
    else keys.set(value, new Set([key]))
  }

  get(table: string, key: string): Row | null {
    const change = this.changed.get(`${table}/${key}`)
    return change ? change.row : this.store.get(table, key)
  }

  rows(table: string): Row[] {
    const rows = new Map(this.store.entries(table))
    for (const change of this.changed.values()) if (change.table === table) { if (change.row) rows.set(change.key, change.row); else rows.delete(change.key) }
    return [...rows.values()]
  }

  set(table: string, key: string, row: Row | null): void {
    const old = this.get(table, key)
    for (const index of this.indexes.get(table) ?? []) {
      const value = old && linkedKey(old, index.columns)
      if (value !== null) index.keys.get(value)?.delete(key)
      if (row) Draft.note(index, key, row)
    }
    this.changed.set(`${table}/${key}`, { table, key, row })
  }

  /** Removes a row and what the database would remove or unlink with it. */
  remove(table: string, key: string): void {
    const row = this.get(table, key)
    if (!row) return
    if (table === 'side_quests') this.keepTopics(row)
    this.set(table, key, null)
    for (const [child, { links }] of Object.entries(SCHEMA)) {
      for (const link of links) {
        if (link.target !== table) continue
        for (const childKey of [...this.find(child, link.columns, linkedKey(row, link.targetColumns))]) {
          const childRow = this.get(child, childKey)
          if (!childRow) continue
          if (link.onDelete === 'cascade') this.remove(child, childKey)
          else if (link.onDelete === 'set-null') this.set(child, childKey, { ...childRow, ...Object.fromEntries((link.cleared ?? link.columns).map((column) => [column, null])) })
          else throw new DataError('23503', `${child} still uses this record.`)
        }
      }
    }
  }

  /** Same as the database: learning sessions keep a deleted quest's title as their topic. */
  private keepTopics(quest: Row): void {
    for (const session of this.rows('learning_sessions')) {
      if (session.quest_id === quest.id && !String(session.topic ?? '').trim()) {
        this.set('learning_sessions', keyOf('learning_sessions', session), { ...session, topic: String(quest.title).slice(0, 160) })
      }
    }
  }

  check(table: string, row: Row): void {
    const { columns, key, unique, links } = SCHEMA[table]
    for (const [name, column] of Object.entries(columns)) {
      if (column.required && !column.generated && row[name] == null) throw new DataError('23502', `${table}.${name} is required.`)
    }
    const own = keyOf(table, row)
    for (const set of [key, ...unique]) {
      if ([...this.find(table, set, linkedKey(row, set))].some((key) => key !== own)) throw new DataError('23505', `This ${table} record already exists.`)
    }
    for (const link of links) {
      const value = isAccountLink(link) ? null : linkedKey(row, link.columns)
      // A row may point to itself, which is not in the draft yet.
      if (value !== null && this.find(link.target, link.targetColumns, value).size === 0 && !(link.target === table && linkedKey(row, link.targetColumns) === value)) throw new DataError('23503', `${table} points to a missing ${link.target} record.`)
    }
  }
}

export class Store {
  private tables = new Map<string, Map<string, Row>>()
  private queue: Edit[] = []
  private keptItems: Kept[] = []
  private turn: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<() => void>()
  private readonly disk: Disk
  constructor(disk: Disk) { this.disk = disk }

  async open(): Promise<void> {
    const { rows, edits, kept } = await this.disk.load()
    this.tables = new Map()
    for (const { table, key, row } of rows) this.table(table).set(key, row)
    this.queue = [...edits]
    this.keptItems = [...kept]
  }

  private table(name: string): Map<string, Row> {
    if (!(name in SCHEMA)) throw new DataError('42P01', `There is no table ${name}.`)
    let rows = this.tables.get(name)
    if (!rows) this.tables.set(name, (rows = new Map()))
    return rows
  }

  get(table: string, key: string): Row | null { return this.table(table).get(key) ?? null }
  entries(table: string): Iterable<[string, Row]> { return this.table(table).entries() }
  get edits(): readonly Edit[] { return this.queue }
  get kept(): readonly Kept[] { return this.keptItems }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /**
   * Runs one change at a time. Nothing is visible to readers until it is on disk; a failure changes nothing.
   * `remove` takes ids of edits and of kept versions.
   */
  change<T>(work: (draft: Draft) => { result: T; add?: Edit[]; remove?: string[]; keep?: Kept[] }): Promise<T> {
    const run = async () => {
      const draft = new Draft(this)
      const { result, add = [], remove = [], keep = [] } = work(draft)
      const rows = [...draft.changed.values()]
      if (rows.length === 0 && add.length === 0 && remove.length === 0 && keep.length === 0) return result
      await this.disk.save({ rows, edits: add, removed: remove, kept: keep })
      for (const { table, key, row } of rows) { if (row) this.table(table).set(key, row); else this.table(table).delete(key) }
      const replaced = new Map(add.map((edit) => [edit.id, edit]))
      const queued = new Set(this.queue.map(({ id }) => id))
      this.queue = [...this.queue.filter(({ id }) => !remove.includes(id)).map((edit) => replaced.get(edit.id) ?? edit), ...add.filter(({ id }) => !queued.has(id))]
      this.keptItems = [...this.keptItems.filter(({ id }) => !remove.includes(id)), ...keep]
      for (const listener of this.listeners) listener()
      return result
    }
    const next = this.turn.then(run, run)
    this.turn = next.catch(() => undefined)
    return next
  }
}
