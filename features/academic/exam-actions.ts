'use server'

import { actionSession, field, finish, localClock, requireId, type ActionSession } from '@/features/pillars/pillar-actions-kit'
import { getOwnedSubject } from './academic-service'
import { examClock, examInputSchema, isPastExam } from './exam-domain'
import { getOwnedExam } from './exam-service'

const HOME = '/academic'
const LIST = '#exams'

const readExam = (formData: FormData) => examInputSchema.safeParse({
  title: field(formData, 'title'), date: field(formData, 'date'), time: field(formData, 'time'), subjectId: field(formData, 'subjectId'), notes: field(formData, 'notes'),
})

async function ownedExam(formData: FormData) {
  const examId = requireId(formData, 'examId', HOME)
  const session = await actionSession()
  const exam = await getOwnedExam(session.supabase, session.userId, examId)
  if (!exam) finish(HOME, 'record-not-found', LIST)
  return { ...session, exam }
}

async function requireSubject({ supabase, userId }: ActionSession, subjectId: string | null): Promise<void> {
  if (subjectId && !(await getOwnedSubject(supabase, userId, subjectId))) finish(HOME, 'record-not-found', LIST)
}

export async function addExamAction(formData: FormData): Promise<void> {
  const parsed = readExam(formData)
  if (!parsed.success) finish(HOME, 'exam-invalid', LIST)
  const session = await actionSession()
  const { title, date, time, subjectId, notes } = parsed.data
  await requireSubject(session, subjectId)
  const { error } = await session.supabase.from('exams').insert({ user_id: session.userId, title, exam_date: date, exam_time: time, subject_id: subjectId, notes })
  finish(HOME, error ? 'save-failed' : 'exam-added', LIST)
}

export async function updateExamAction(formData: FormData): Promise<void> {
  const { supabase, userId, exam } = await ownedExam(formData)
  // A failed edit opens the same exam again.
  const [editing, row] = [`${HOME}?exam=${exam.id}`, `#exam-${exam.id}`]
  const parsed = readExam(formData)
  if (!parsed.success) finish(editing, 'exam-invalid', row)
  const { title, date, time, subjectId, notes } = parsed.data
  await requireSubject({ supabase, userId }, subjectId)
  const { timeZone } = await localClock({ supabase, userId }, editing, row)
  // A postponed exam will have a result to add after its new date.
  const past = isPastExam({ exam_date: date, exam_time: time }, examClock(new Date(), timeZone))
  const { error } = await supabase.from('exams')
    .update({ title, exam_date: date, exam_time: time, subject_id: subjectId, notes, result_skipped: exam.result_skipped && past })
    .eq('id', exam.id).eq('user_id', userId)
  finish(error ? editing : HOME, error ? 'save-failed' : 'exam-updated', error ? row : LIST)
}

export async function deleteExamAction(formData: FormData): Promise<void> {
  const { supabase, userId, exam } = await ownedExam(formData)
  const { error } = await supabase.from('exams').delete().eq('id', exam.id).eq('user_id', userId)
  finish(HOME, error ? 'save-failed' : 'exam-deleted', LIST)
}

export async function skipExamResultAction(formData: FormData): Promise<void> {
  const { supabase, userId, exam } = await ownedExam(formData)
  const { error } = await supabase.from('exams').update({ result_skipped: true }).eq('id', exam.id).eq('user_id', userId)
  finish(HOME, error ? 'save-failed' : 'exam-result-skipped', LIST)
}

/** Results belong to a subject, so an exam without one gets a subject first; then its result form opens. */
export async function chooseExamSubjectAction(formData: FormData): Promise<void> {
  const subjectId = requireId(formData, 'subjectId', HOME)
  const { supabase, userId, exam } = await ownedExam(formData)
  await requireSubject({ supabase, userId }, subjectId)
  const { error } = await supabase.from('exams').update({ subject_id: subjectId }).eq('id', exam.id).eq('user_id', userId)
  if (error) finish(HOME, 'save-failed', LIST)
  finish(`${HOME}/${subjectId}?exam=${exam.id}`, 'exam-updated', '#add-assessment')
}
