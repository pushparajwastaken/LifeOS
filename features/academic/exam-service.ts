import type { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/paging'
import { uuidSchema } from '@/features/quests/quest-domain'
import { awaitsResult, examClock, isPastExam, splitExams } from './exam-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type ExamRow = {
  id: string
  title: string
  exam_date: string
  exam_time: string | null
  subject_id: string | null
  assessment_id: string | null
  result_skipped: boolean
  notes: string | null
}

const EXAM_SELECT = 'id,title,exam_date,exam_time,subject_id,assessment_id,result_skipped,notes'

export async function getExams(supabase: Supabase, userId: string, timeZone: string) {
  const now = examClock(new Date(), timeZone)
  const { data, error } = await fetchAllRows(() => supabase.from('exams').select(EXAM_SELECT).eq('user_id', userId).order('exam_date', { ascending: false }), { max: 2000 })
  const { upcoming, past } = splitExams(data as ExamRow[], now)
  return { upcoming, past: past.map((exam) => ({ ...exam, awaitsResult: awaitsResult(exam, now) })), hasLoadError: Boolean(error) }
}

export async function getOwnedExam(supabase: Supabase, userId: string, examId: string): Promise<ExamRow | null> {
  const { data, error } = await supabase.from('exams').select(EXAM_SELECT).eq('id', examId).eq('user_id', userId).maybeSingle()
  return error || !data ? null : (data as ExamRow)
}

/** The user's exam when it is over and belongs to the subject, so that an assessment there can be its result. */
export async function getFinishedExam(supabase: Supabase, userId: string, examId: string, subjectId: string, timeZone: string): Promise<ExamRow | null> {
  const exam = await getOwnedExam(supabase, userId, examId)
  return exam && exam.subject_id === subjectId && isPastExam(exam, examClock(new Date(), timeZone)) ? exam : null
}

/** The exam to fill the assessment form with; null when the id is not usable or the result already exists. */
export async function getExamForResult(supabase: Supabase, userId: string, examId: string | undefined, subjectId: string, timeZone: string): Promise<ExamRow | null> {
  if (!uuidSchema.safeParse(examId).success) return null
  const exam = await getFinishedExam(supabase, userId, examId as string, subjectId, timeZone)
  return exam && !exam.assessment_id ? exam : null
}
