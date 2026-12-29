'use server'

import { actionSession, field, finisher, isUuid, localClock, safeReturnPath, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import { getOwnedSubject } from '@/features/academic/academic-service'
import { getOwnedQuest } from '@/features/quests/quest-service'
import { getOwnedResource } from '@/features/resources/resource-service'
import { sessionInputSchema, sessionInputToRow } from './learning-domain'
import { getOwnedSession } from './learning-service'

const finish: Finish = finisher('/learning', '/quests', '/library')
const returnPath = (formData: FormData) => safeReturnPath(field(formData, 'returnTo'), ['quests', 'library'], '/learning')

/** The session row from the form, or a redirect when it is invalid or names a quest, resource or subject the user does not own. */
async function sessionRow(formData: FormData, session: ActionSession, returnTo: string) {
  const parsed = sessionInputSchema.safeParse({
    questId: field(formData, 'questId'),
    resourceId: field(formData, 'resourceId'),
    subjectId: field(formData, 'subjectId'),
    topic: field(formData, 'topic'),
    pillar: field(formData, 'pillar'),
    sessionType: field(formData, 'sessionType'),
    date: field(formData, 'date'),
    time: field(formData, 'time'),
    durationMinutes: field(formData, 'durationMinutes'),
    notes: field(formData, 'notes'),
  })
  if (!parsed.success) finish(returnTo, parsed.error.issues.some((issue) => issue.path[0] === 'topic') ? 'session-needs-topic' : 'input-invalid')
  const { questId, resourceId, subjectId } = parsed.data
  if (questId && !(await getOwnedQuest(session.supabase, session.userId, questId))) finish(returnTo, 'record-not-found')
  if (resourceId && !(await getOwnedResource(session.supabase, session.userId, resourceId))) finish(returnTo, 'record-not-found')
  const subject = subjectId ? await getOwnedSubject(session.supabase, session.userId, subjectId) : null
  if (subjectId && !subject) finish(returnTo, 'record-not-found')
  const { timeZone } = await localClock(session, returnTo)
  return sessionInputToRow(parsed.data, timeZone, subject?.name)
}

export async function logSessionAction(formData: FormData): Promise<void> {
  const returnTo = returnPath(formData)
  const session = await actionSession()
  const row = await sessionRow(formData, session, returnTo)
  const { error } = await session.supabase.from('learning_sessions').insert({ user_id: session.userId, ...row })
  finish(returnTo, error ? 'save-failed' : 'session-logged')
}

async function requireOwnedSession(formData: FormData) {
  const sessionId = field(formData, 'sessionId')
  const returnTo = returnPath(formData)
  if (!isUuid(sessionId)) finish(returnTo, 'record-not-found')
  const context = await actionSession()
  const session = await getOwnedSession(context.supabase, context.userId, sessionId)
  if (!session) finish(returnTo, 'record-not-found')
  return { ...context, session, returnTo }
}

export async function updateSessionAction(formData: FormData): Promise<void> {
  const { supabase, userId, session, returnTo } = await requireOwnedSession(formData)
  if (session.deleted_at) finish(returnTo, 'record-not-found')
  const row = await sessionRow(formData, { supabase, userId }, returnTo)
  const { data, error } = await supabase.from('learning_sessions').update(row)
    .eq('id', session.id).eq('user_id', userId).is('deleted_at', null).select('id').maybeSingle()
  finish(returnTo, error || !data ? 'save-failed' : 'session-updated')
}

/** Soft delete: the database stamps deleted_at with its own clock. */
export async function deleteSessionAction(formData: FormData): Promise<void> {
  const { supabase, userId, session, returnTo } = await requireOwnedSession(formData)
  const { data, error } = await supabase.from('learning_sessions').update({ deleted_at: new Date().toISOString() })
    .eq('id', session.id).eq('user_id', userId).is('deleted_at', null).select('id').maybeSingle()
  if (error || !data) finish(returnTo, 'save-failed')
  finish(`${returnTo}?undo=${session.id}`, 'session-deleted')
}

export async function restoreSessionAction(formData: FormData): Promise<void> {
  const { supabase, userId, session, returnTo } = await requireOwnedSession(formData)
  const { data, error } = await supabase.from('learning_sessions').update({ deleted_at: null })
    .eq('id', session.id).eq('user_id', userId).not('deleted_at', 'is', null).select('id').maybeSingle()
  if (error?.code === 'P0001') finish(returnTo, 'restore-expired')
  finish(returnTo, error || !data ? 'save-failed' : 'session-restored')
}

/** Permanent delete, only for sessions that are already in Recently deleted. */
export async function purgeSessionAction(formData: FormData): Promise<void> {
  const { supabase, userId, session, returnTo } = await requireOwnedSession(formData)
  if (field(formData, 'confirm') !== 'purge') finish(returnTo, 'delete-unconfirmed')
  const { data, error } = await supabase.from('learning_sessions').delete()
    .eq('id', session.id).eq('user_id', userId).not('deleted_at', 'is', null).select('id').maybeSingle()
  finish(returnTo, error || !data ? 'save-failed' : 'session-purged')
}
