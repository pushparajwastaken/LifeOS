// Answers the website's services and actions from the phone's own data, so they work without a connection.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppUser } from '../auth/neon-auth'
import { DataError, SCHEMA, keyOf, linkedKey, type Draft, type Edit, type Row, type Store } from './store'
import { baseTable, compare, matchesLike, matchesSearch, project, readTable, sortRows, type Operator, type Order, type Test } from './query'

type Failure = { code: string; message: string }
type Answer = { data: unknown; error: Failure | null; count: number | null; status: number }
type Options = { store: Store; user: () => Promise<{ user: AppUser | null; error: unknown }>; newId: () => string; now?: () => Date }

const RESTORE_DAYS = 30

/** The value the database would fill in. Every default in schema.json must be covered; a test checks that. */
export function defaultValue(expression: string, tools: { newId: () => string; now: () => Date }): unknown {
  if (expression === 'gen_random_uuid()') return tools.newId()
  if (expression === 'now()') return tools.now().toISOString()
  if (expression === "(now() + '24:00:00'::interval)") return new Date(tools.now().getTime() + 86_400_000).toISOString()
  if (expression === 'true' || expression === 'false') return expression === 'true'
  if (/^-?\d+(\.\d+)?$/.test(expression)) return Number(expression)
  const text = /^'((?:[^']|'')*)'::(text|jsonb)$/.exec(expression)
  if (!text) throw new Error(`Unknown default: ${expression}`)
  const value = text[1].replaceAll("''", "'")
  return text[2] === 'jsonb' ? JSON.parse(value) : value
}

const differs = (a: unknown, b: unknown) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)

export function createLocalClient({ store, user, newId, now = () => new Date() }: Options): SupabaseClient {
  const source = { rows: (table: string) => [...store.entries(table)].map(([, row]) => row) }

  function newRow(table: string, values: Row): Row {
    const row: Row = {}
    for (const [name, column] of Object.entries(SCHEMA[table].columns)) {
      if (column.generated) continue
      row[name] = name in values && values[name] !== undefined ? values[name] : column.default ? defaultValue(column.default, { newId, now }) : null
    }
    for (const name of Object.keys(values)) if (!(name in SCHEMA[table].columns)) throw new DataError('PGRST204', `There is no column ${table}.${name}.`)
    if (table === 'learning_sessions') row.deleted_at = null
    return row
  }

  function insert(draft: Draft, table: string, values: Row): Edit {
    const row = newRow(table, values)
    const key = keyOf(table, row)
    if (draft.get(table, key)) throw new DataError('23505', `This ${table} record already exists.`)
    draft.check(table, row)
    draft.set(table, key, row)
    return { id: newId(), at: now().toISOString(), table, key, kind: 'insert', values: row, base: {} }
  }

  function update(draft: Draft, table: string, row: Row, values: Row): Edit | null {
    const next: Row = { ...row, ...values }
    if (table === 'learning_sessions') guardSession(row, next)
    if ('updated_at' in SCHEMA[table].columns) next.updated_at = now().toISOString()
    const names = Object.keys(next).filter((name) => name !== 'updated_at' && differs(next[name], row[name]))
    const key = keyOf(table, row)
    if (keyOf(table, next) !== key) throw new DataError('0A000', 'A record cannot change its id.')
    draft.check(table, next)
    draft.set(table, key, next)
    if (names.length === 0) return null
    const only = (from: Row) => Object.fromEntries(names.map((name) => [name, from[name] ?? null]))
    return { id: newId(), at: now().toISOString(), table, key, kind: 'update', values: only(next), base: only(row) }
  }

  /** Same rules as the database's guard for deleted learning sessions. */
  function guardSession(old: Row, next: Row): void {
    if (old.deleted_at == null) {
      if (next.deleted_at != null) next.deleted_at = now().toISOString()
      return
    }
    const edited = Object.keys(next).some((name) => !['deleted_at', 'updated_at'].includes(name) && differs(next[name], old[name]))
    if (edited) throw new DataError('P0001', 'A deleted learning session cannot be edited.')
    if (next.deleted_at != null && differs(next.deleted_at, old.deleted_at)) throw new DataError('P0001', 'The deletion time of a learning session cannot be changed.')
    if (next.deleted_at == null && Date.parse(String(old.deleted_at)) <= now().getTime() - RESTORE_DAYS * 86_400_000) throw new DataError('P0001', 'This learning session can no longer be restored.')
  }

  class Query implements PromiseLike<Answer> {
    private readonly tests: Test[] = []
    private readonly orders: Order[] = []
    private columns: string | null = null
    private write: { kind: 'insert' | 'update' | 'delete' | 'upsert'; values: Row[]; conflict: string[]; ignore: boolean } | null = null
    private first = 0
    private last = Infinity
    private shape: 'many' | 'maybe' | 'one' = 'many'
    private counted = false
    private head = false
    private readonly name: string
    constructor(name: string) { this.name = name }

    private where(test: Test) { this.tests.push(test); return this }
    private compare(column: string, operator: Operator, value: unknown) { return this.where(compare(this.name, column, operator, value)) }

    select(columns = '*', { count, head = false }: { count?: 'exact'; head?: boolean } = {}) {
      this.columns = columns.replace(/\s+/g, '')
      this.counted = count === 'exact'
      this.head = head
      return this
    }
    insert(values: Row | Row[]) { this.write = { kind: 'insert', values: [values].flat(), conflict: [], ignore: false }; return this }
    update(values: Row) { this.write = { kind: 'update', values: [values], conflict: [], ignore: false }; return this }
    delete() { this.write = { kind: 'delete', values: [], conflict: [], ignore: false }; return this }
    upsert(values: Row | Row[], { onConflict, ignoreDuplicates = false }: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
      this.write = { kind: 'upsert', values: [values].flat(), conflict: onConflict?.split(',').map((name) => name.trim()) ?? SCHEMA[this.name].key, ignore: ignoreDuplicates }
      return this
    }

    eq(column: string, value: unknown) { return this.compare(column, 'eq', value) }
    neq(column: string, value: unknown) { return this.compare(column, 'neq', value) }
    gt(column: string, value: unknown) { return this.compare(column, 'gt', value) }
    gte(column: string, value: unknown) { return this.compare(column, 'gte', value) }
    lt(column: string, value: unknown) { return this.compare(column, 'lt', value) }
    lte(column: string, value: unknown) { return this.compare(column, 'lte', value) }
    is(column: string, value: null | boolean) { return this.where((row) => (row[column] ?? null) === value) }
    in(column: string, values: readonly unknown[]) {
      if (['text', 'uuid'].includes(SCHEMA[baseTable(this.name)].columns[column]?.type)) {
        const wanted = new Set(values.map(String))
        return this.where((row) => row[column] != null && wanted.has(String(row[column])))
      }
      const tests = values.map((value) => compare(this.name, column, 'eq', value))
      return this.where((row) => tests.some((test) => test(row)))
    }
    ilike(column: string, pattern: string) { return this.where((row) => matchesLike(row[column], pattern)) }
    textSearch(_column: string, query: string) { return this.where((row) => matchesSearch(this.name, row, query)) }
    not(column: string, operator: string, value: unknown) {
      if (operator !== 'is') throw new Error(`"not ${operator}" is not supported on the phone.`)
      return this.where((row) => (row[column] ?? null) !== value)
    }
    or(filters: string) {
      const tests = filters.split(',').map((filter) => {
        const match = /^(\w+)\.eq\.([^,()]+)$/.exec(filter)
        if (!match) throw new Error(`"${filter}" is not supported on the phone.`)
        return compare(this.name, match[1], 'eq', match[2])
      })
      return this.where((row) => tests.some((test) => test(row)))
    }

    order(column: string, { ascending = true, nullsFirst = !ascending }: { ascending?: boolean; nullsFirst?: boolean } = {}) {
      this.orders.push({ column, ascending, nullsFirst })
      return this
    }
    limit(count: number) { this.last = Math.min(this.last, this.first + count - 1); return this }
    range(from: number, to: number) { this.first = from; this.last = to; return this }
    maybeSingle() { this.shape = 'maybe'; return this }
    single() { this.shape = 'one'; return this }

    private matching(rows: Row[]) { return rows.filter((row) => this.tests.every((test) => test(row))) }

    private save(): Promise<Row[]> {
      const { kind, values, conflict, ignore } = this.write!
      const table = this.name
      if (!(table in SCHEMA)) throw new DataError('42809', `${table} can only be read.`)
      return store.change((draft) => {
        const add: Array<Edit | null> = []
        const touched: string[] = []
        if (kind === 'insert' || kind === 'upsert') {
          for (const value of values) {
            const [same] = kind === 'upsert' ? draft.find(table, conflict, linkedKey(value, conflict)) : []
            const existing = same === undefined ? null : draft.get(table, same)
            if (existing && ignore) continue
            const edit = existing ? update(draft, table, existing, value) : insert(draft, table, value)
            add.push(edit)
            touched.push(existing ? keyOf(table, existing) : edit!.key)
          }
        } else {
          for (const row of this.matching(draft.rows(table))) {
            const key = keyOf(table, row)
            if (kind === 'update') { add.push(update(draft, table, row, values[0])); touched.push(key); continue }
            // The answer to a delete is the row as it was.
            draft.remove(table, key)
            add.push({ id: newId(), at: now().toISOString(), table, key, kind: 'delete', values: {}, base: row })
          }
        }
        const deleted = kind === 'delete' ? add.map((edit) => edit!.base) : []
        const result = kind === 'delete' ? deleted : touched.map((key) => draft.get(table, key)!)
        return { result, add: add.filter((edit) => edit !== null) }
      })
    }

    private async run(): Promise<Answer> {
      const failed = (code: string, message: string, status = 400): Answer => ({ data: null, error: { code, message }, count: null, status })
      try {
        const matched = this.write ? await this.save() : this.matching(readTable(source, this.name))
        const count = this.counted ? matched.length : null
        if (this.columns === null || this.head) return { data: null, error: null, count, status: this.write ? 204 : 200 }
        const page = sortRows(this.name, matched, this.orders).slice(this.first, this.last === Infinity ? undefined : this.last + 1)
        const data = page.map((row) => project(source, this.name, row, this.columns!))
        if (this.shape === 'many') return { data, error: null, count, status: 200 }
        if (data.length > 1 || (data.length === 0 && this.shape === 'one')) return failed('PGRST116', `${data.length} records were found instead of one.`, 406)
        return { data: data[0] ?? null, error: null, count, status: 200 }
      } catch (error) {
        // A query the phone can't answer is a mistake in the app, so it is not hidden as a failed save.
        if (error instanceof DataError) return failed(error.code, error.message, error.code === '23505' ? 409 : 400)
        throw error
      }
    }

    then<A = Answer, B = never>(done?: ((answer: Answer) => A | PromiseLike<A>) | null, failed?: ((reason: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
      return this.run().then(done, failed)
    }
  }

  /** The database's own function for repeating tasks: closes this one and adds the next, together or not at all. */
  async function completeRepeating({ p_task_id: id, p_expected_due_at: expected, p_next_due_at: nextDue }: Record<string, unknown>): Promise<Answer> {
    const completed = await store.change<boolean>((draft) => {
      const task = draft.get('tasks', String(id))
      const sameTime = (a: unknown, b: unknown) => (a == null || b == null ? a == b : Date.parse(String(a)) === Date.parse(String(b)))
      if (!task || !['todo', 'in_progress'].includes(String(task.status)) || task.recurrence == null || !sameTime(task.due_at, expected)) return { result: false }
      const edit = update(draft, 'tasks', task, { status: 'done', completed_at: now().toISOString() })!
      const { title, description, priority, pillar, estimated_minutes, recurrence, user_id } = task
      const next = insert(draft, 'tasks', { user_id, title, description, priority, pillar, estimated_minutes, recurrence, status: 'todo', due_at: nextDue })
      return { result: true, add: [{ ...edit, next: next.values }] }
    })
    return { data: completed, error: null, count: null, status: 200 }
  }

  return {
    from: (name: string) => {
      if (!(baseTable(name) in SCHEMA)) throw new Error(`There is no table ${name}.`)
      return new Query(name)
    },
    rpc: async (name: string, values: Record<string, unknown>) => {
      if (name !== 'lifeos_complete_repeating_task') throw new Error(`${name} is not supported on the phone.`)
      return completeRepeating(values)
    },
    auth: {
      getUser: async () => {
        const answer = await user()
        return { data: { user: answer.user }, error: answer.error }
      },
    },
  } as unknown as SupabaseClient
}
