// What the Knowledge vault screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { NOTE_RELATIONS, RELATION_LABELS, TAG_MAX, getNoteConnections } from '@/features/notes/note-connections'
import { NOTE_LIMITS, NOTE_TYPES, NOTE_TYPE_LABELS, type NoteFilter } from '@/features/notes/note-domain'
import { getNoteDetailData, getNoteListData, type NoteDetail } from '@/features/notes/note-service'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'

export const NOTE_FILTERS: Array<{ value: NoteFilter; label: string }> = [{ value: 'all', label: 'All notes' }, { value: 'linked', label: 'Linked to a quest' }, { value: 'unlinked', label: 'Unlinked' }]

export const loadNotes = async (client: SupabaseClient, userId: string, filter: NoteFilter, query: string) => ({ ...(await getNoteListData(client, userId, filter, query)), ...(await clock(client, userId)) })
export async function loadNote(client: SupabaseClient, userId: string, noteId: string) {
  const [detail, connections, now] = await Promise.all([getNoteDetailData(client, userId, noteId), getNoteConnections(client, userId, noteId), clock(client, userId)])
  return { detail, connections, ...now }
}

export const noteFields = (note?: NoteDetail): FormField[] => [
  { name: 'title', label: 'Title', required: true, max: NOTE_LIMITS.title, value: asText(note?.title) },
  { name: 'body', label: 'Note', kind: 'long', max: NOTE_LIMITS.body, value: asText(note?.body) },
  { name: 'noteType', label: 'Type', kind: 'choice', options: optionsFrom(NOTE_TYPES, NOTE_TYPE_LABELS), value: note?.note_type ?? 'idea' },
  { name: 'sourceUrl', label: 'Source link (optional)', kind: 'link', max: NOTE_LIMITS.sourceUrl, placeholder: 'https://', value: asText(note?.source_url) },
]
export const tagFields = (suggestions: readonly string[]): FormField[] => [{ name: 'tag', label: 'Tag', required: true, max: TAG_MAX, hint: suggestions.length ? `Tags you already use: ${suggestions.slice(0, 12).join(', ')}` : undefined }]
export const noteLinkFields = (notes: ReadonlyArray<{ id: string; title: string }>): FormField[] => [
  { name: 'relation', label: 'How they connect', kind: 'choice', options: NOTE_RELATIONS.map((value) => ({ value, label: RELATION_LABELS[value].outgoing })), value: 'related' },
  pickOne('targetId', 'Note', notes),
]
/** A required choice of one saved record. */
export const pickOne = (name: string, label: string, items: ReadonlyArray<{ id: string; title: string }>): FormField => ({ name, label, kind: 'choice', required: true, options: items.map(({ id, title }) => ({ value: id, label: title })) })
