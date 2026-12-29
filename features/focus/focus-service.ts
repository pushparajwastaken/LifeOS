import type { createClient } from '@/lib/supabase/server'
import type { SessionType } from '@/features/learning/learning-domain'
import type { FocusKind, FocusMode, FocusTimer } from './focus-domain'
import type { FocusSnapshot } from './focus-control'

type Supabase = Awaited<ReturnType<typeof createClient>>

const TIMER_COLUMNS = 'id,kind,subject_id,quest_id,project_id,topic,session_type,mode,focus_minutes,break_minutes,earlier_minutes,running_since,elapsed_seconds'

type TimerRow = {
  id: string
  kind: FocusKind
  subject_id: string | null
  quest_id: string | null
  project_id: string | null
  topic: string | null
  session_type: SessionType
  mode: FocusMode
  focus_minutes: number
  break_minutes: number
  earlier_minutes: number
  running_since: string | null
  elapsed_seconds: number
}

async function readLinkName(supabase: Supabase, userId: string, row: TimerRow): Promise<string | null> {
  if (row.subject_id) return (await supabase.from('subjects').select('name').eq('id', row.subject_id).eq('user_id', userId).maybeSingle()).data?.name ?? null
  if (row.quest_id) return (await supabase.from('side_quests').select('title').eq('id', row.quest_id).eq('user_id', userId).maybeSingle()).data?.title ?? null
  if (row.project_id) return (await supabase.from('projects').select('name').eq('id', row.project_id).eq('user_id', userId).maybeSingle()).data?.name ?? null
  return null
}

/** The user's timer (null when there is none) and the server time of this reading. Null when it could not be read. */
export async function readFocusTimer(supabase: Supabase, userId: string): Promise<FocusSnapshot | null> {
  const at = Date.now()
  const { data, error } = await supabase.from('focus_timers').select(TIMER_COLUMNS).eq('user_id', userId).maybeSingle()
  if (error) return null
  if (!data) return { timer: null, at }
  const row = data as TimerRow
  const timer: FocusTimer = {
    id: row.id,
    kind: row.kind,
    topic: row.topic,
    linkName: await readLinkName(supabase, userId, row),
    sessionType: row.session_type,
    mode: row.mode,
    focusMinutes: row.focus_minutes,
    breakMinutes: row.break_minutes,
    earlierMinutes: row.earlier_minutes,
    runningSince: row.running_since,
    elapsedSeconds: row.elapsed_seconds,
  }
  return { timer, at }
}

export type ProjectOption = { id: string; name: string }

export type FocusStartData = { snapshot: FocusSnapshot | null; projects: ProjectOption[]; projectsFailed: boolean }

/** What the start form needs besides the subjects and quests that the learning log already loads. */
export async function getFocusStartData(supabase: Supabase, userId: string): Promise<FocusStartData> {
  const [snapshot, projects] = await Promise.all([
    readFocusTimer(supabase, userId),
    supabase.from('projects').select('id,name,status').eq('user_id', userId).in('status', ['active', 'paused']).order('updated_at', { ascending: false }).limit(200),
  ])
  return {
    snapshot,
    projects: ((projects.data ?? []) as ProjectOption[]).map(({ id, name }) => ({ id, name })),
    projectsFailed: Boolean(projects.error),
  }
}
