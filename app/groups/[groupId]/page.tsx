import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AppShell } from '@/components/layout/app-shell'
import { GroupPage } from '@/features/groups/components/group-page'
import { parseBoardPeriod } from '@/features/groups/group-domain'
import { getGroupPage } from '@/features/groups/group-service'
import { uuidSchema } from '@/features/quests/quest-domain'
import { getPageSession } from '@/lib/page-session'
import { siteUrl } from '@/lib/site-url'

export const metadata: Metadata = {
  title: 'Study group',
  description: 'Who is studying now, and the group’s focus time.',
}

type PageProps = { params: Promise<{ groupId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function StudyGroupPage({ params, searchParams }: PageProps) {
  const [{ groupId }, search, session] = await Promise.all([params, searchParams, getPageSession()])
  if (!uuidSchema.safeParse(groupId).success) notFound()
  const period = parseBoardPeriod(first(search.period))
  const data = await getGroupPage(session.supabase, session.userId, groupId, period)
  if (!data) notFound()
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <GroupPage data={data} period={period} timeZone={session.timeZone} siteUrl={siteUrl()} notice={first(search.notice)} />
    </AppShell>
  )
}
