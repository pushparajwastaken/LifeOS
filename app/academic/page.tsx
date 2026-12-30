import { pageMetadata } from '@/lib/page-metadata'
import { AppShell } from '@/components/layout/app-shell'
import { AcademicOverview } from '@/features/academic/components/academic-overview'
import { getAcademicOverview } from '@/features/academic/academic-service'
import { getExams } from '@/features/academic/exam-service'
import { pillarSession } from '@/features/pillars/pillar-actions-kit'

export const generateMetadata = pageMetadata('/academic', { title: 'Academic', description: 'Subjects, topics, spaced revision, assessments and an error log.' })

type PageProps = { searchParams: Promise<{ notice?: string | string[]; exam?: string | string[]; subject?: string | string[] }> }

export default async function AcademicPage({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([pillarSession(), searchParams])
  const [data, exams] = await Promise.all([
    getAcademicOverview(session.supabase, session.userId, session.today, session.timeZone),
    getExams(session.supabase, session.userId, session.timeZone),
  ])
  const notice = Array.isArray(params.notice) ? params.notice[0] : params.notice
  const editingExamId = Array.isArray(params.exam) ? params.exam[0] : params.exam
  const newExamSubjectId = Array.isArray(params.subject) ? params.subject[0] : params.subject
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <AcademicOverview data={data} exams={exams} today={session.today} notice={notice} editingExamId={editingExamId} newExamSubjectId={newExamSubjectId} />
    </AppShell>
  )
}
