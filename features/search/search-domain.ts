// Global search rules: text cleaning, sources, ranking, grouping and links.
// Pure TypeScript with no app imports, so node:test can load it directly.
import { canonicalizeUrl } from '../resources/resource-domain.ts'
import { escapeLikePattern, tasksHref, type TaskView } from '../tasks/task-domain.ts'

/** `fetch` rows are read per type so the best matches can be ranked first; `perType` are shown. */
export const SEARCH_LIMITS = { query: 100, fetch: 20, perType: 5 } as const

export type RecordType = 'task' | 'habit' | 'goal' | 'quest' | 'note' | 'resource' | 'book' | 'project' | 'subject'
export type AddKind = 'task' | 'note' | 'session' | 'link'

export type SearchSource = {
  type: RecordType
  label: string
  table: string
  titleColumn: 'title' | 'name'
  detailColumn: 'status' | 'active' | 'author' | null
}

/** Also the order in which groups are shown. tests/search-domain.test.mjs checks tables and columns against the migrations. */
export const SEARCH_SOURCES: readonly SearchSource[] = [
  { type: 'task', label: 'Tasks', table: 'tasks', titleColumn: 'title', detailColumn: 'status' },
  { type: 'habit', label: 'Habits', table: 'habits', titleColumn: 'name', detailColumn: 'active' },
  { type: 'goal', label: 'Goals', table: 'goals', titleColumn: 'title', detailColumn: 'status' },
  { type: 'quest', label: 'Side quests', table: 'side_quests', titleColumn: 'title', detailColumn: 'status' },
  { type: 'note', label: 'Notes', table: 'knowledge_notes', titleColumn: 'title', detailColumn: null },
  { type: 'resource', label: 'Library', table: 'learning_resources', titleColumn: 'title', detailColumn: 'status' },
  { type: 'book', label: 'Books', table: 'books', titleColumn: 'title', detailColumn: 'author' },
  { type: 'project', label: 'Projects', table: 'projects', titleColumn: 'name', detailColumn: 'status' },
  { type: 'subject', label: 'Subjects', table: 'subjects', titleColumn: 'name', detailColumn: null },
]

export type SearchRow = { id: string; title?: string; name?: string; status?: string | null; active?: boolean | null; author?: string | null }
export type SearchHit = { type: RecordType; id: string; title: string; detail: string | null; href: string }
export type SourceResult = { type: RecordType; items: SearchHit[]; more: boolean; failed: boolean }
export type SearchResponse = { query: string; sources: SourceResult[] }

/** Cuts text to `max` UTF-16 units without splitting a character such as an emoji. */
function cut(value: string, max: number): string {
  if (value.length <= max) return value
  const code = value.charCodeAt(max - 1)
  return value.slice(0, code >= 0xd800 && code <= 0xdbff ? max - 1 : max)
}

export function cleanSearchText(value: unknown): string {
  if (typeof value !== 'string') return ''
  return cut(value.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim(), SEARCH_LIMITS.query).trim()
}

/**
 * Pattern for a literal substring match. The Supabase API turns `*` into `%` and offers no escape, so `*` becomes
 * the single-character wildcard and `toHits` then drops anything without a real star.
 */
export function likePattern(query: string): string {
  return `%${escapeLikePattern(query).replaceAll('*', '_')}%`
}

const RECORD_PATHS: Record<Exclude<RecordType, 'task'>, string> = {
  habit: '/habits',
  goal: '/goals',
  quest: '/quests',
  note: '/knowledge',
  resource: '/library',
  book: '/intellectual/books',
  project: '/professional',
  subject: '/academic',
}

/** Tasks have no page of their own, so they open the Tasks page filtered to the title. */
export function recordHref(type: RecordType, id: string, title: string, status: string | null): string {
  if (type !== 'task') return `${RECORD_PATHS[type]}/${id}`
  const view: TaskView = status === 'done' || status === 'cancelled' ? status : 'open'
  return tasksHref({ view, pillar: null, query: cut(title, SEARCH_LIMITS.query).trim() })
}

function contains(title: string, query: string): boolean {
  return title.toLowerCase().includes(query.toLowerCase())
}

function rank(title: string, query: string): number {
  const text = title.toLowerCase()
  const wanted = query.toLowerCase()
  if (text === wanted) return 0
  if (text.startsWith(wanted)) return 1
  return text.includes(` ${wanted}`) ? 2 : 3
}

function detailOf(row: SearchRow): string | null {
  if (row.active === false) return 'Archived'
  if (row.author) return row.author
  if (!row.status) return null
  if (row.status === 'todo') return 'To do'
  const words = row.status.replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function toHits(source: SearchSource, rows: readonly SearchRow[], query: string): SourceResult {
  const hits = rows
    .map((row) => ({ row, title: row[source.titleColumn] ?? '' }))
    .filter(({ title }) => !query.includes('*') || contains(title, query))
    .sort((a, b) => rank(a.title, query) - rank(b.title, query))
    .map(({ row, title }) => ({
      type: source.type, id: row.id, title, detail: detailOf(row), href: recordHref(source.type, row.id, title, row.status ?? null),
    }))
  return { type: source.type, items: hits.slice(0, SEARCH_LIMITS.perType), more: hits.length > SEARCH_LIMITS.perType, failed: false }
}

/** Words people use for a page that its menu name does not contain. Only a whole word counts. */
const PAGE_WORDS: Record<string, string> = {
  '/': 'home dashboard',
  '/knowledge': 'notes',
  '/learning': 'learning sessions',
  '/library': 'resources links',
  '/intellectual': 'books reading',
  '/academic': 'subjects study',
  '/professional': 'projects',
  '/physical': 'workouts sleep',
}

export type PageLink = { label: string; href: string }

export function searchPages(query: string, links: readonly PageLink[]): Array<{ title: string; href: string }> {
  return links
    .filter((link) => contains(link.label, query) || (PAGE_WORDS[link.href] ?? '').split(' ').includes(query.toLowerCase()))
    .map((link) => ({ title: link.label.charAt(0).toUpperCase() + link.label.slice(1), href: link.href }))
}

export type SearchOption =
  | { id: string; kind: 'link'; title: string; detail: string | null; href: string }
  | { id: string; kind: 'add'; title: string; addKind: AddKind }
export type SearchSection = { id: 'page' | 'add' | RecordType; label: string; options: SearchOption[]; more: boolean }

const ADD_LABELS: Record<AddKind, string> = { task: 'Add a task', note: 'Add a note', session: 'Log a learning session', link: 'Save a link' }

function addSection(query: string, simpler: boolean): SearchSection {
  // The simpler layout's Add box works out the kind itself.
  if (simpler) return { id: 'add', label: 'Add', more: false, options: [{ id: 'add-task', kind: 'add', addKind: 'task', title: query ? `Add “${query}”` : 'Add something new' }] }
  const kinds: AddKind[] = query === ''
    ? ['task', 'note', 'session', 'link']
    : canonicalizeUrl(query).ok ? ['link', 'task', 'note', 'session'] : ['task', 'note', 'session']
  return {
    id: 'add', label: 'Add', more: false,
    options: kinds.map((addKind) => ({ id: `add-${addKind}`, kind: 'add', addKind, title: ADD_LABELS[addKind] })),
  }
}

/**
 * Groups for the results list. While a newer search is running, earlier results stay only if they still match
 * what is typed, so Enter can never open something unrelated.
 */
export function buildSections(query: string, links: readonly PageLink[], response: SearchResponse | null, simpler = false): SearchSection[] {
  const pages: SearchSection = {
    id: 'page', label: 'Pages', more: false,
    options: searchPages(query, links).map((page) => ({ id: `page-${page.href}`, kind: 'link', detail: null, ...page })),
  }
  if (query === '') return [addSection(query, simpler), pages]
  const records = SEARCH_SOURCES.map((source): SearchSection => {
    const result = response?.sources.find((entry) => entry.type === source.type)
    const items = (result?.items ?? []).filter((item) => response?.query === query || contains(item.title, query))
    return {
      id: source.type, label: source.label, more: result?.more ?? false,
      options: items.map((item) => ({ id: `${item.type}-${item.id}`, kind: 'link', title: item.title, detail: item.detail, href: item.href })),
    }
  })
  return [pages, ...records].filter((section) => section.options.length > 0).concat(addSection(query, simpler))
}

/** The option Enter uses before any arrow key: the first match, or adding once nothing was found. */
export function defaultOptionId(sections: readonly SearchSection[], searching: boolean): string | null {
  const first = sections.flatMap((section) => section.options)[0]
  if (!first || (first.kind === 'add' && searching)) return null
  return first.id
}

export function moveActive(ids: readonly string[], current: string | null, key: 'ArrowDown' | 'ArrowUp'): string | null {
  if (ids.length === 0) return null
  const index = current === null ? -1 : ids.indexOf(current)
  if (key === 'ArrowDown') return ids[(index + 1) % ids.length]
  return ids[index <= 0 ? ids.length - 1 : index - 1]
}

export function failedSourcesMessage(response: SearchResponse): string | null {
  const names = SEARCH_SOURCES
    .filter((source) => response.sources.some((entry) => entry.type === source.type && entry.failed))
    .map((source) => source.label.toLowerCase())
  if (names.length === 0) return null
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `Could not search ${list}. Matches there may be missing.`
}

export type LatestAnswer<T> = { input: string; ok: true; value: T } | { input: string; ok: false }

/**
 * Runs one request at a time and keeps only the newest waiting one. Next.js runs a page's server actions one after
 * another, so sending every keystroke would make each search wait for all the earlier ones.
 */
export function createLatestRunner<T>(run: (input: string) => Promise<T>, onAnswer: (answer: LatestAnswer<T>) => void) {
  let wanted: string | null = null
  let running = false

  async function start(input: string) {
    running = true
    let answer: LatestAnswer<T>
    try {
      answer = { input, ok: true, value: await run(input) }
    } catch {
      answer = { input, ok: false }
    }
    running = false
    if (wanted === null) return
    if (wanted === input) onAnswer(answer)
    else void start(wanted)
  }

  return {
    request(input: string) {
      wanted = input
      if (!running) void start(input)
    },
    cancel() {
      wanted = null
    },
  }
}
