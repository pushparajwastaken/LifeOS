import type { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/paging'
import { addDays, weekWindow, ANALYTICS_WEEKS } from './analytics-domain'
import {
  HEATMAP_WEEKS,
  localNow,
  minutesByDay,
  parseStudyDate,
  parseStudyView,
  placeSessions,
  studyPeriod,
  subjectTotals,
  usualTimes,
  weekPace,
  type StudyEntry,
  type StudyPeriod,
  type StudySessionRow,
  type StudyView,
  type SubjectTotal,
  type UsualTimes,
  type WeekPace,
} from './study-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type StudyInsightsData = {
  today: string
  timeZone: string
  view: StudyView
  /** The date the period was chosen with. */
  date: string
  period: StudyPeriod
  /** Sessions of the period, oldest first, with the totals made from them. */
  entries: StudyEntry[]
  periodMinutes: number
  subjects: SubjectTotal[]
  subjectNames: Map<string, string>
  subjectsFailed: boolean
  /** Monday of each heatmap week, oldest first, and the studied days in them. */
  heatmapWeeks: string[]
  byDay: Map<string, number>
  hasRecentStudy: boolean
  /** From the last 12 weeks. */
  usual: UsualTimes | null
  pace: WeekPace
  /** True when there were more sessions than are read, so the oldest are uncounted. */
  truncated: boolean
}

const MAX_ROWS = 20000

/** Midnight UTC `days` after `date`. A day of slack covers every timezone; days are then sorted out by local date. */
const boundary = (date: string, days: number) => `${addDays(date, days)}T00:00:00.000Z`

export async function getStudyInsights(supabase: Supabase, userId: string, timeZone: string, params: { view?: unknown; date?: unknown }, now = new Date()): Promise<StudyInsightsData> {
  const { today, minutes: nowMinutes } = localNow(now, timeZone)
  const view = parseStudyView(params.view)
  const date = parseStudyDate(params.date, today)
  const period = studyPeriod(view, date)
  const heatmapWeeks = weekWindow(today, HEATMAP_WEEKS)
  const recentStart = heatmapWeeks[0]

  // Newest first, so that the oldest sessions are the ones left out if there are ever too many.
  const sessions = (from: string) => supabase.from('active_learning_sessions').select('id,subject_id,topic,started_at,duration_minutes')
    .eq('user_id', userId).gte('started_at', from).order('started_at', { ascending: false })
  const [recent, older, subjectRows] = await Promise.all([
    fetchAllRows(() => sessions(boundary(recentStart, -1)), { max: MAX_ROWS }),
    period.start < recentStart
      ? fetchAllRows(() => sessions(boundary(period.start, -1)).lt('started_at', boundary(period.end, 2)), { max: MAX_ROWS })
      : null,
    fetchAllRows(() => supabase.from('subjects').select('id,name').eq('user_id', userId), { max: MAX_ROWS }),
  ])
  // Missing sessions would read as "no study", which is worse than an error page with "Try again".
  if (recent.error || older?.error) throw new Error('The learning sessions could not be read.')

  const place = (rows: unknown[]) => placeSessions(rows as StudySessionRow[], timeZone, today)
  const recentEntries = place(recent.data).filter((entry) => entry.date >= recentStart)
  const olderEntries = older ? place(older.data).filter((entry) => entry.date < recentStart) : []
  const entries = [...olderEntries, ...recentEntries].filter((entry) => entry.date >= period.start && entry.date <= period.end)
  const usualStart = weekWindow(today, ANALYTICS_WEEKS)[0]
  const subjectNames = new Map((subjectRows.data as Array<{ id: string; name: string }>).map((subject) => [subject.id, subject.name]))

  return {
    today,
    timeZone,
    view,
    date,
    period,
    entries,
    periodMinutes: entries.reduce((sum, entry) => sum + entry.minutes, 0),
    subjects: subjectTotals(entries, subjectNames),
    subjectNames,
    subjectsFailed: Boolean(subjectRows.error),
    heatmapWeeks,
    byDay: minutesByDay(recentEntries),
    hasRecentStudy: recentEntries.length > 0,
    usual: usualTimes(recentEntries.filter((entry) => entry.date >= usualStart)),
    pace: weekPace(recentEntries, today, nowMinutes),
    truncated: recent.truncated || Boolean(older?.truncated),
  }
}
