import { pageMetadata } from '@/lib/page-metadata'
import { AppShell } from '@/components/layout/app-shell'
import { getSubjectOptions } from '@/features/academic/subject-options'
import { NoteOverview } from '@/features/notes/components/note-overview'
import { parseNoteFilter } from '@/features/notes/note-domain'
import { getNoteListData } from '@/features/notes/note-service'
import { getPageSession } from '@/lib/page-session'

export const generateMetadata = pageMetadata('/knowledge', {
  title: 'Knowledge vault',
  description: 'Your notes, ideas and explanations, linked to the side quests they support.',
})

type PageProps = { searchParams: Promise<{ filter?: string | string[]; q?: string | string[]; notice?: string | string[]; subject?: string | string[] }> }

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function KnowledgePage({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([getPageSession(), searchParams])
  const [data, subjects] = await Promise.all([
    getNoteListData(session.supabase, session.userId, parseNoteFilter(first(params.filter)), first(params.q)),
    getSubjectOptions(session.supabase, session.userId),
  ])
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <NoteOverview data={data} subjects={subjects} newSubjectId={first(params.subject)} timeZone={session.timeZone} notice={first(params.notice)} />
    </AppShell>
  )
}
