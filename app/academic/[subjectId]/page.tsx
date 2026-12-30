import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AppShell } from '@/components/layout/app-shell'
import { SubjectDetail } from '@/features/academic/components/subject-detail'
import { getSubjectDetail } from '@/features/academic/academic-service'
import { getExamForResult } from '@/features/academic/exam-service'
import { pillarSession } from '@/features/pillars/pillar-actions-kit'
import { uuidSchema } from '@/features/quests/quest-domain'

export const metadata: Metadata = { title: 'Subject', description: 'To-dos, exams, revision cards, notes, marks and study time for one subject.' }

type PageProps = { params: Promise<{ subjectId: string }>; searchParams: Promise<{ notice?: string | string[]; exam?: string | string[] }> }

export default async function SubjectPage({ params, searchParams }: PageProps) {
  const [{ subjectId }, search, session] = await Promise.all([params, searchParams, pillarSession()])
  if (!uuidSchema.safeParse(subjectId).success) notFound()
  const examId = Array.isArray(search.exam) ? search.exam[0] : search.exam
  const [data, exam] = await Promise.all([
    getSubjectDetail(session.supabase, session.userId, subjectId, session.timeZone),
    getExamForResult(session.supabase, session.userId, examId, subjectId, session.timeZone),
  ])
  if (!data) notFound()
  const notice = Array.isArray(search.notice) ? search.notice[0] : search.notice
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <SubjectDetail data={data} today={session.today} timeZone={session.timeZone} notice={notice} exam={exam} />
    </AppShell>
  )
}
