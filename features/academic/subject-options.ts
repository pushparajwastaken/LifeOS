import 'server-only'

import { field, isUuid, type ActionSession } from '@/features/pillars/pillar-actions-kit'
import { fetchAllRows } from '@/lib/paging'
import { getOwnedSubject } from './academic-service'

export type SubjectOption = { id: string; name: string }

/**
 * The user's subjects by name, for a `SubjectField`. Empty when they can't be read: the field is then left out
 * of the form, and saving keeps the stored subject.
 */
export async function getSubjectOptions(supabase: ActionSession['supabase'], userId: string): Promise<SubjectOption[]> {
  const { data, error } = await fetchAllRows(() => supabase.from('subjects').select('id,name').eq('user_id', userId).order('name', { ascending: true }), { max: 2000 })
  return error ? [] : (data as SubjectOption[])
}

/**
 * The subject column to save from a form with a `SubjectField`, or null when the subject is not the user's.
 * A form without the field changes nothing: the user has no subjects, or opened the page before the field existed.
 */
export async function chosenSubject(formData: FormData, { supabase, userId }: ActionSession): Promise<{ subject_id?: string | null } | null> {
  if (!formData.has('subjectId')) return {}
  const subjectId = field(formData, 'subjectId')
  if (!subjectId) return { subject_id: null }
  return isUuid(subjectId) && (await getOwnedSubject(supabase, userId, subjectId)) ? { subject_id: subjectId } : null
}
