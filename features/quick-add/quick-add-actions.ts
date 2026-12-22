'use server'

import { revalidatePath } from 'next/cache'
import { sessionInputToRow, zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { noteInputToRow } from '@/features/notes/note-domain'
import { titleFromUrl } from '@/features/resources/resource-domain'
import { findResourceByCanonical } from '@/features/resources/resource-service'
import { getCommandSession, readTimeZone, type CommandSession } from '@/features/search/command-session'
import { dueWallClock } from '@/features/tasks/task-domain'
import { addedLink, readQuickAdd, type QuickAddField, type QuickAddInput, type QuickAddParsed } from './quick-add-domain'

export type QuickAddResult =
  | { ok: true; title: string; href: string; existed: boolean }
  | { ok: false; field: QuickAddField | null; message: string }

type SignedIn = Extract<CommandSession, { ok: true }>
type Parsed<K extends QuickAddParsed['kind']> = Extract<QuickAddParsed, { kind: K }>

const failed = (message: string): QuickAddResult => ({ ok: false, field: null, message })
/** A refusal from the database has a code. Without one the reply was lost, and the row may exist. */
const notSaved = (error: { code?: string } | null): QuickAddResult => failed(error?.code
  ? 'Could not save. Nothing was added; try again.'
  : 'No answer from the database, so this may or may not have been saved. Check before you try again.')
const NO_TIME_ZONE = 'Could not read your time zone, so the date might have been wrong. Nothing was added; try again.'

function refresh(...paths: string[]) {
  for (const path of paths) revalidatePath(path)
}

/** The profile time zone, for reading dates in the form. Null means it could not be read. */
export async function getQuickAddTimeZoneAction(): Promise<string | null> {
  const session = await getCommandSession()
  return session.ok ? readTimeZone(session.supabase, session.userId) : null
}

async function addTask({ supabase, userId }: SignedIn, { data }: Parsed<'task'>): Promise<QuickAddResult> {
  const due = dueWallClock(data)
  const timeZone = due ? await readTimeZone(supabase, userId) : null
  if (due && !timeZone) return failed(NO_TIME_ZONE)
  const { data: row, error } = await supabase.from('tasks').insert({
    user_id: userId, status: 'todo', title: data.title, priority: data.priority,
    due_at: due && timeZone ? zonedLocalToUtcIso(due.date, due.time, timeZone) : null,
  }).select('id').single()
  if (error || !row) return notSaved(error)
  refresh('/tasks', '/', '/analytics', '/planner', '/calendar')
  return { ok: true, title: data.title, href: addedLink('task', row.id, data.title), existed: false }
}

async function addNote({ supabase, userId }: SignedIn, { data }: Parsed<'note'>): Promise<QuickAddResult> {
  const { data: row, error } = await supabase.from('knowledge_notes').insert({ user_id: userId, ...noteInputToRow(data) }).select('id').single()
  if (error || !row) return notSaved(error)
  refresh('/knowledge', '/quests')
  return { ok: true, title: data.title, href: addedLink('note', row.id, data.title), existed: false }
}

async function addSession({ supabase, userId }: SignedIn, { data }: Parsed<'session'>): Promise<QuickAddResult> {
  const timeZone = await readTimeZone(supabase, userId)
  if (!timeZone) return failed(NO_TIME_ZONE)
  const { data: row, error } = await supabase.from('learning_sessions').insert({ user_id: userId, ...sessionInputToRow(data, timeZone) }).select('id').single()
  if (error || !row) return notSaved(error)
  refresh('/learning', '/', '/analytics', '/planner')
  return { ok: true, title: data.topic ?? '', href: addedLink('session', row.id, ''), existed: false }
}

/** Same rule as the library page: a link that is already saved is reused, never duplicated or overwritten. */
async function addLink({ supabase, userId }: SignedIn, { data, canonical }: Parsed<'link'>): Promise<QuickAddResult> {
  const title = data.title ?? titleFromUrl(canonical)
  const already = (id: string | undefined): QuickAddResult => ({ ok: true, title: canonical.url, href: id ? addedLink('link', id, title) : '/library', existed: true })
  const existing = await findResourceByCanonical(supabase, userId, canonical.canonical)
  if (existing) return already(existing.id)
  const { data: row, error } = await supabase.from('learning_resources').insert({
    user_id: userId, url: canonical.url, canonical_url: canonical.canonical, url_source: 'user',
    title, title_source: 'user', resource_type: canonical.inferredType, origin: 'manual',
  }).select('id').single()
  if (error?.code === '23505') return already((await findResourceByCanonical(supabase, userId, canonical.canonical))?.id)
  if (error || !row) return notSaved(error)
  refresh('/library', '/quests', '/learning')
  return { ok: true, title, href: addedLink('link', row.id, title), existed: false }
}

/** Saves one item and reports back, so the dialog can stay open with the typed text if something goes wrong. */
export async function quickAddAction(input: QuickAddInput): Promise<QuickAddResult> {
  const parsed = readQuickAdd(input)
  if (!parsed.ok) return parsed
  const session = await getCommandSession()
  if (!session.ok) {
    return failed(session.reason === 'signed-out'
      ? 'You are signed out. Nothing was added. Sign in from another tab, then try again.'
      : 'Could not check that you are signed in. Nothing was added; try again.')
  }
  switch (parsed.kind) {
    case 'task': return addTask(session, parsed)
    case 'note': return addNote(session, parsed)
    case 'session': return addSession(session, parsed)
    case 'link': return addLink(session, parsed)
  }
}
