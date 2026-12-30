// Reads rows the way the website's database API does: filters, order, counts and linked records.
import { SCHEMA, type Link, type Row } from './store'

export type Source = { rows(table: string): Row[] }
export type Test = (row: Row) => boolean

const VIEWS: Record<string, { table: string; keep: Test; hidden: string[] }> = {
  active_learning_sessions: { table: 'learning_sessions', keep: (row) => row.deleted_at == null, hidden: ['deleted_at'] },
}
export const baseTable = (name: string) => VIEWS[name]?.table ?? name

export function readTable(source: Source, name: string): Row[] {
  const view = VIEWS[name]
  return view ? source.rows(view.table).filter(view.keep) : source.rows(name)
}

/** Times are compared as moments, because "Z" and "+00:00" are the same time written differently. */
function comparable(table: string, column: string, value: unknown): unknown {
  if (value == null) return null
  const type = SCHEMA[baseTable(table)].columns[column]?.type
  if (!type) throw new Error(`There is no column ${table}.${column}.`)
  if (type.startsWith('timestamp')) return Date.parse(String(value))
  if (type === 'integer' || type.startsWith('numeric')) return Number(value)
  return type === 'boolean' ? value === true || value === 'true' : String(value)
}

export type Operator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte'
export function compare(table: string, column: string, operator: Operator, value: unknown): Test {
  const wanted = comparable(table, column, value) as string | number
  return (row) => {
    const own = comparable(table, column, row[column]) as string | number | null
    // As in SQL, an empty value matches no comparison, not even "not equal".
    if (own === null || wanted === null) return false
    if (operator === 'eq') return own === wanted
    if (operator === 'neq') return own !== wanted
    if (operator === 'gt') return own > wanted
    if (operator === 'gte') return own >= wanted
    return operator === 'lt' ? own < wanted : own <= wanted
  }
}

/** LIKE without regard to case. A backslash makes the next character literal. */
export function matchesLike(value: unknown, pattern: string): boolean {
  if (value == null) return false
  const source = pattern.replace(/\\([\s\S])|%|_|[^\\%_]/g, (part, escaped?: string) => {
    if (part === '%') return '[\\s\\S]*'
    if (part === '_') return '[\\s\\S]'
    return (escaped ?? part).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  })
  return new RegExp(`^${source}$`, 'iu').test(String(value))
}

const SEARCHED: Record<string, string[]> = { knowledge_notes: ['title', 'body'], learning_resources: ['title', 'category', 'notes'] }

/** Every word must begin some word of the text; "-word" excludes. Close to the website's search, without its word stems. */
export function matchesSearch(table: string, row: Row, query: string): boolean {
  const words = (SEARCHED[table] ?? []).map((column) => String(row[column] ?? '')).join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u)
  const terms = query.toLowerCase().split(/\s+/).map((term) => ({ not: term.startsWith('-'), parts: term.split(/[^\p{L}\p{N}]+/u).filter(Boolean) })).filter(({ parts }) => parts.length > 0)
  return terms.length > 0 && terms.every(({ not, parts }) => parts.every((part) => words.some((word) => word.startsWith(part))) !== not)
}

export type Order = { column: string; ascending: boolean; nullsFirst: boolean }
export function sortRows(table: string, rows: Row[], orders: Order[]): Row[] {
  return [...rows].sort((a, b) => {
    for (const { column, ascending, nullsFirst } of orders) {
      const [left, right] = [comparable(table, column, a[column]), comparable(table, column, b[column])] as Array<string | number | null>
      if (left === right) continue
      if (left === null || right === null) return (left === null) === nullsFirst ? -1 : 1
      return (left < right ? -1 : 1) * (ascending ? 1 : -1)
    }
    return 0
  })
}

/** Splits "a,b(c,d)" at the commas outside brackets. */
function parts(columns: string): string[] {
  const found: string[] = []
  let depth = 0
  let current = ''
  for (const character of columns) {
    if (character === '(') depth += 1
    if (character === ')') depth -= 1
    if (character === ',' && depth === 0) { found.push(current.trim()); current = '' } else current += character
  }
  return [...found, current.trim()].filter(Boolean)
}

const same = (from: Row, own: string[], to: Row, other: string[]) => own.every((column, index) => from[column] != null && from[column] === to[other[index]])

function linked(source: Source, table: string, row: Row, target: string, hint: string | undefined, columns: string): unknown {
  const pick = (links: Link[], other: string) => links.filter((link) => link.target === other && (!hint || link.name === hint))
  const [up] = pick(SCHEMA[table].links, target)
  if (up) {
    const parent = source.rows(target).find((candidate) => same(row, up.columns, candidate, up.targetColumns))
    return parent ? project(source, target, parent, columns) : null
  }
  const [down] = pick(SCHEMA[target]?.links ?? [], table)
  if (!down) throw new Error(`${table} and ${target} are not linked.`)
  return source.rows(target).filter((candidate) => same(candidate, down.columns, row, down.targetColumns)).map((child) => project(source, target, child, columns))
}

/** The requested columns of a row, always as a copy. */
export function project(source: Source, name: string, row: Row, columns: string): Row {
  const table = baseTable(name)
  const result: Row = {}
  for (const part of parts(columns)) {
    const embed = /^(\w+)(?:!(\w+))?\((.*)\)$/s.exec(part)
    if (embed) result[embed[1]] = linked(source, table, row, embed[1], embed[2], embed[3])
    else if (part === '*') Object.assign(result, Object.fromEntries(Object.entries(row).filter(([column]) => !VIEWS[name]?.hidden.includes(column))))
    else if (!(part in SCHEMA[table].columns)) throw new Error(`There is no column ${name}.${part}.`)
    else result[part] = row[part] ?? null
  }
  return result
}
