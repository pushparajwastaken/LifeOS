// A small in-memory stand-in for the Supabase client, for testing services and actions without a database.
// It covers only the query features LifeOS uses, applies the API row cap (max_rows), and can be told to fail.
// It does not check RLS, grants, foreign keys or check constraints: those need the staging tests.

export const API_ROW_CAP = 1000
const DB_ERROR = { code: 'XX000', message: 'injected failure' }

const read = (row, column) => row[column] ?? null
function compare(a, b) {
  if (a === b) return 0
  return a < b ? -1 : 1
}

class Query {
  constructor(db, table) {
    this.db = db
    this.table = table
    this.operation = 'select'
    this.filters = []
    this.orders = []
    this.returning = true
  }

  select(columns = '*', options = {}) {
    if (this.operation === 'select') Object.assign(this, { columns, head: options.head, count: options.count })
    else this.returning = true
    return this
  }
  insert(values) { return this.write('insert', values) }
  update(values) { return this.write('update', values) }
  delete() { return this.write('delete') }
  upsert(values, options = {}) {
    this.conflict = options
    return this.write('upsert', values)
  }
  write(operation, values) {
    Object.assign(this, { operation, values, returning: false })
    return this
  }

  where(test) {
    this.filters.push(test)
    return this
  }
  eq(column, value) { return this.where((row) => read(row, column) === value) }
  neq(column, value) { return this.where((row) => read(row, column) !== value) }
  is(column, value) { return this.where((row) => read(row, column) === value) }
  in(column, values) { return this.where((row) => values.includes(read(row, column))) }
  not(column, _operator, value) { return this.where((row) => read(row, column) !== value) }
  gte(column, value) { return this.where((row) => read(row, column) !== null && row[column] >= value) }
  gt(column, value) { return this.where((row) => read(row, column) !== null && row[column] > value) }
  lt(column, value) { return this.where((row) => read(row, column) !== null && row[column] < value) }
  lte(column, value) { return this.where((row) => read(row, column) !== null && row[column] <= value) }

  order(column, { ascending = true, nullsFirst = !ascending } = {}) {
    this.orders.push({ column, ascending, nullsFirst })
    return this
  }
  limit(size) {
    this.size = size
    return this
  }
  range(from, to) {
    this.from = from
    this.size = to - from + 1
    return this
  }
  single() {
    this.one = 'single'
    return this
  }
  maybeSingle() {
    this.one = 'maybe'
    return this
  }

  then(resolve, reject) {
    return Promise.resolve().then(() => this.run()).then(resolve, reject)
  }

  run() {
    const call = { table: this.table, operation: this.operation, values: this.values, orders: this.orders.map(({ column }) => column) }
    this.db.calls.push(call)
    if (this.db.shouldFail(call)) return { data: null, count: null, error: DB_ERROR }
    const rows = (this.db.tables[this.table] ??= [])
    const matches = rows.filter((row) => this.filters.every((test) => test(row)))
    if (this.operation === 'select') return this.shape(this.page(matches), matches.length)
    if (this.operation === 'delete') {
      this.db.tables[this.table] = rows.filter((row) => !matches.includes(row))
      return this.shape(matches)
    }
    if (this.operation === 'update') {
      for (const row of matches) Object.assign(row, this.values)
      return this.shape(matches)
    }
    const keys = this.conflict?.onConflict?.split(',')
    const written = []
    for (const values of [this.values].flat()) {
      const existing = keys && rows.find((row) => keys.every((key) => row[key] === values[key]))
      if (existing && this.conflict.ignoreDuplicates) continue
      if (existing) Object.assign(existing, values)
      const row = existing ?? { id: this.db.nextId(), created_at: new Date().toISOString(), ...values }
      if (!existing) rows.push(row)
      written.push(row)
    }
    return this.shape(written)
  }

  page(matches) {
    const sorted = [...matches].sort((a, b) => {
      for (const { column, ascending, nullsFirst } of this.orders) {
        const [left, right] = [read(a, column), read(b, column)]
        if (left === right) continue
        if (left === null || right === null) return (left === null) === nullsFirst ? -1 : 1
        return ascending ? compare(left, right) : compare(right, left)
      }
      return 0
    })
    const from = this.from ?? 0
    return sorted.slice(from, from + Math.min(this.size ?? API_ROW_CAP, API_ROW_CAP))
  }

  shape(rows, total = rows.length) {
    const count = this.count ? total : null
    if (this.head || !this.returning) return { data: null, count, error: null }
    const copies = rows.map((row) => ({ ...row }))
    if (!this.one) return { data: copies, count, error: null }
    if (copies.length === 1) return { data: copies[0], count, error: null }
    if (copies.length === 0 && this.one === 'maybe') return { data: null, count, error: null }
    return { data: null, count, error: { code: 'PGRST116', message: 'not a single row' } }
  }
}

/** Creates a fake client. `fail(match)` makes matching calls return an error until `heal()`. */
export function fakeSupabase(tables = {}, { user = { id: 'user-1' }, authError = null } = {}) {
  let ids = 0
  let failures = []
  const db = {
    tables,
    calls: [],
    functions: {},
    nextId: () => `00000000-0000-4000-8000-${String((ids += 1)).padStart(12, '0')}`,
    shouldFail: (call) => failures.some((test) => test(call)),
    fail(match) {
      failures.push(typeof match === 'function' ? match : (call) => Object.entries(match).every(([key, value]) => call[key] === value))
    },
    heal() { failures = [] },
    from: (table) => new Query(db, table),
    auth: { getUser: async () => ({ data: { user }, error: authError }) },
    async rpc(name, args) {
      const call = { table: null, operation: 'rpc', name, values: args }
      db.calls.push(call)
      if (db.shouldFail(call)) return { data: null, error: DB_ERROR }
      const run = db.functions[name]
      if (!run) return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${name}` } }
      return { data: run(args), error: null }
    },
  }
  return db
}
