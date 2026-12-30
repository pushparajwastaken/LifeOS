import { pageMetadata } from '@/lib/page-metadata'
import { AppShell } from '@/components/layout/app-shell'
import { getLocalDateKey } from '@/features/habits/habit-domain'
import { DailyPlanner } from '@/features/planner/components/daily-planner'
import { DayTimeline } from '@/features/planner/components/day-timeline'
import { parsePlannerDate } from '@/features/planner/planner-domain'
import { getPlannerData } from '@/features/planner/planner-service'
import { parsePlannerView } from '@/features/planner/timeline-domain'
import { getTimelineData } from '@/features/planner/timeline-service'
import { uuidSchema } from '@/features/quests/quest-domain'
import { getPageSession } from '@/lib/page-session'

export const generateMetadata = pageMetadata('/planner', {
  title: 'Daily planner',
  description: 'Plan a day from your tasks, see its habits and learning, and close it with a short review.',
})

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function PlannerPage({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([getPageSession(), searchParams])
  const { supabase, userId, timeZone } = session
  const now = new Date()
  const today = getLocalDateKey(now, timeZone)
  const date = parsePlannerDate(first(params.date), today)
  const notice = first(params.notice)
  const planner = parsePlannerView(first(params.view)) === 'timeline'
    ? <DayTimeline data={await getTimelineData(supabase, userId, date, timeZone, uuidSchema.safeParse(first(params.block)).data ?? null)} today={today} timeZone={timeZone} nowMs={now.getTime()} notice={notice} adding={first(params.add) === 'block'} />
    : <DailyPlanner data={await getPlannerData(supabase, userId, date, today, timeZone)} today={today} timeZone={timeZone} notice={notice} />
  return <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>{planner}</AppShell>
}
