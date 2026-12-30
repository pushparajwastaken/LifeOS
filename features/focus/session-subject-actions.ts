'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { subjectInputSchema } from '@/features/academic/academic-domain'
import { getOwnedSubject } from '@/features/academic/academic-service'
import { uuidSchema } from '@/features/quests/quest-domain'
import { getCommandSession, type CommandSession } from '@/features/search/command-session'
import { fetchAllRows } from '@/lib/paging'

const inputSchema = z.object({
  sessionId: uuidSchema,
  subjectId: uuidSchema.optional(),
  newName: subjectInputSchema.shape.name.optional(),
  taskId: uuidSchema.optional(),
}).refine((input) => Boolean(input.subjectId) !== Boolean(input.newName))

export type SessionSubjectInput = { sessionId: string; subjectId?: string; newName?: string; taskId?: string }
export type SessionSubjectResult = { ok: boolean; text: string }

type SignedIn = Extract<CommandSession, { ok: true }>
type Subject = { id: string; name: string }

const refused = (text: string): SessionSubjectResult => ({ ok: false, text })
const NOT_SAVED = 'The subject could not be saved. Your time is safe; try again.'

async function subjectNamed({ supabase, userId }: SignedIn, name: string): Promise<Subject | null> {
  const { data, error } = await fetchAllRows(() => supabase.from('subjects').select('id,name').eq('user_id', userId), { max: 2000 })
  if (error) throw new Error('subjects could not be read')
  return (data as Subject[]).find((subject) => subject.name.trim().toLowerCase() === name.toLowerCase()) ?? null
}

/** The user's subject with this name in any case, made when there is none. */
async function findOrCreateSubject(session: SignedIn, name: string): Promise<Subject | null> {
  const existing = await subjectNamed(session, name)
  if (existing) return existing
  const { data, error } = await session.supabase.from('subjects').insert({ user_id: session.userId, name, color: 'sage' }).select('id,name').single()
  // A double click: the first one made it a moment ago.
  if (error?.code === '23505') return subjectNamed(session, name)
  return error ? null : (data as Subject)
}

/** Answers "Which subject was that?" for a saved session, and gives its to-do the same subject if it has none. */
export async function setSessionSubjectAction(input: SessionSubjectInput): Promise<SessionSubjectResult> {
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return refused('Type a subject name of 120 characters or fewer.')
  const { sessionId, subjectId, newName, taskId } = parsed.data
  const session = await getCommandSession()
  if (!session.ok) return refused(session.reason === 'signed-out' ? 'You are signed out. Your time is safe; sign in from another tab, then try again.' : NOT_SAVED)
  const { supabase, userId } = session

  // Checked first, so a session that isn't the user's never makes a subject.
  const { data: study, error: studyError } = await supabase.from('learning_sessions').select('id').eq('id', sessionId).eq('user_id', userId).maybeSingle()
  if (studyError) return refused(NOT_SAVED)
  if (!study) return refused('That study session could not be found.')

  const subject = await (subjectId ? getOwnedSubject(supabase, userId, subjectId) : findOrCreateSubject(session, newName ?? '')).catch(() => null)
  if (!subject) return refused(NOT_SAVED)
  const { data, error } = await supabase.from('learning_sessions').update({ subject_id: subject.id, pillar: 'academic' }).eq('id', sessionId).eq('user_id', userId).select('id').maybeSingle()
  if (error || !data) return refused(NOT_SAVED)
  // The time counts already, so a to-do that can't be changed is no reason to ask again.
  if (taskId) await supabase.from('tasks').update({ subject_id: subject.id }).eq('id', taskId).eq('user_id', userId).is('subject_id', null)
  revalidatePath('/', 'layout')
  return { ok: true, text: `Saved to ${subject.name}.` }
}
