'use server'

import { chosenSubject } from '@/features/academic/subject-options'
import { actionSession, field, finisher, isUuid, requireId, safeReturnPath, type Finish } from '@/features/pillars/pillar-actions-kit'
import { getOwnedQuest } from '@/features/quests/quest-service'
import { NOTE_TYPES, QUEST_NOTE_TYPE, noteInputSchema, noteInputToRow } from './note-domain'
import { getOwnedNote } from './note-service'

const finish: Finish = finisher('/knowledge', '/quests', '/academic')
const returnPath = (formData: FormData) => safeReturnPath(field(formData, 'returnTo'), ['quests', 'knowledge'], '/knowledge')

function readNoteInput(formData: FormData) {
  const noteType = field(formData, 'noteType') || QUEST_NOTE_TYPE
  return noteInputSchema.safeParse({
    title: field(formData, 'title'),
    noteType: (NOTE_TYPES as readonly string[]).includes(noteType) ? noteType : '',
    body: field(formData, 'body'),
    sourceUrl: field(formData, 'sourceUrl'),
  })
}

export async function createNoteAction(formData: FormData): Promise<void> {
  const questId = field(formData, 'questId')
  const returnTo = returnPath(formData)
  const parsed = readNoteInput(formData)
  if (!parsed.success) finish(returnTo, 'input-invalid')
  const { supabase, userId } = await actionSession()

  if (questId && !isUuid(questId)) finish(returnTo, 'record-not-found')
  const quest = questId ? await getOwnedQuest(supabase, userId, questId) : null
  if (questId && !quest) finish(returnTo, 'record-not-found')
  const subject = await chosenSubject(formData, { supabase, userId })
  if (!subject) finish(returnTo, 'record-not-found')

  const { data, error } = await supabase
    .from('knowledge_notes')
    .insert({ user_id: userId, ...noteInputToRow(parsed.data), ...subject })
    .select('id')
    .single()
  if (error || !data) finish(returnTo, 'save-failed')

  if (quest) {
    const { error: linkError } = await supabase.from('quest_notes').insert({ user_id: userId, quest_id: quest.id, note_id: data.id })
    // The note is kept either way; an unlinked note stays reachable from the Notes page.
    finish(returnTo, linkError ? 'note-created-unlinked' : 'note-created')
  }
  finish(`/knowledge/${data.id}`, 'note-created')
}

export async function updateNoteAction(formData: FormData): Promise<void> {
  const noteId = requireId(formData, 'noteId', '/knowledge')
  const parsed = readNoteInput(formData)
  if (!parsed.success) finish(`/knowledge/${noteId}`, 'input-invalid')
  const { supabase, userId } = await actionSession()
  const subject = await chosenSubject(formData, { supabase, userId })
  if (!subject) finish(`/knowledge/${noteId}`, 'record-not-found')
  const { data, error } = await supabase
    .from('knowledge_notes')
    .update({ ...noteInputToRow(parsed.data), ...subject, updated_at: new Date().toISOString() })
    .eq('id', noteId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()
  finish(`/knowledge/${noteId}`, error || !data ? 'save-failed' : 'note-updated')
}

export async function deleteNoteAction(formData: FormData): Promise<void> {
  const noteId = requireId(formData, 'noteId', '/knowledge')
  if (field(formData, 'confirm') !== 'delete') finish(`/knowledge/${noteId}`, 'delete-unconfirmed')
  const { supabase, userId } = await actionSession()
  // Quest links cascade; quests themselves are unaffected.
  const { data, error } = await supabase.from('knowledge_notes').delete().eq('id', noteId).eq('user_id', userId).select('id').maybeSingle()
  if (error || !data) finish(`/knowledge/${noteId}`, 'save-failed')
  finish('/knowledge', 'note-deleted')
}

async function readLink(formData: FormData) {
  const returnTo = returnPath(formData)
  const noteId = requireId(formData, 'noteId', returnTo)
  const questId = requireId(formData, 'questId', returnTo)
  const context = await actionSession()
  // Ownership is checked here and again by the (id, user_id) foreign keys.
  const [note, quest] = await Promise.all([
    getOwnedNote(context.supabase, context.userId, noteId),
    getOwnedQuest(context.supabase, context.userId, questId),
  ])
  if (!note || !quest) finish(returnTo, 'record-not-found')
  return { ...context, noteId, questId, returnTo }
}

export async function linkNoteToQuestAction(formData: FormData): Promise<void> {
  const { supabase, userId, noteId, questId, returnTo } = await readLink(formData)
  const { error } = await supabase.from('quest_notes').insert({ user_id: userId, quest_id: questId, note_id: noteId })
  finish(returnTo, !error ? 'note-linked' : error.code === '23505' ? 'note-already-linked' : 'save-failed')
}

export async function unlinkNoteFromQuestAction(formData: FormData): Promise<void> {
  const { supabase, userId, noteId, questId, returnTo } = await readLink(formData)
  const { error } = await supabase.from('quest_notes').delete().eq('quest_id', questId).eq('note_id', noteId).eq('user_id', userId)
  finish(returnTo, error ? 'save-failed' : 'note-unlinked')
}
