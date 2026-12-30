'use server'

import { revalidatePath } from 'next/cache'
import { getOwnedSubject } from '@/features/academic/academic-service'
import { guessSubject } from '@/features/academic/subject-match'
import { getSubjectOptions } from '@/features/academic/subject-options'
import { actionSession, field, finisher, type Finish } from '@/features/pillars/pillar-actions-kit'
import { getOwnedProject } from '@/features/professional/professional-service'
import { resolveNotice } from '@/features/quests/quest-notices'
import { getOwnedQuest } from '@/features/quests/quest-service'
import { getCommandSession, type CommandSession } from '@/features/search/command-session'
import type { FocusReply, FocusSnapshot, SubjectQuestion } from './focus-control'
import { FOCUS_DEFAULTS, FOCUS_LIMITS, finishInputSchema, runningInputSchema, startInputSchema, startTaskInputSchema, timerIdSchema } from './focus-domain'
import { readFocusTimer } from './focus-service'

// Starting is a normal form that redirects with a notice. The running-timer bar is on every page, so its actions
// answer in place instead: a redirect would take the user off the page they are working on, and a lost connection
// would lose the offer to try again. The database functions work only on the caller's own timer.

const finish: Finish = finisher('/learning')

export async function startFocusAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await actionSession()
  const parsed = startInputSchema.safeParse({
    kind: field(formData, 'kind'),
    subjectId: field(formData, 'subjectId'),
    questId: field(formData, 'questId'),
    projectId: field(formData, 'projectId'),
    topic: field(formData, 'topic'),
    sessionType: field(formData, 'sessionType'),
    mode: field(formData, 'mode'),
    focusMinutes: field(formData, 'focusMinutes'),
    breakMinutes: field(formData, 'breakMinutes'),
    earlierMinutes: field(formData, 'earlierMinutes'),
  })
  if (!parsed.success) finish('/learning', 'focus-invalid')
  const input = parsed.data
  const owned = await Promise.all([
    input.subjectId ? getOwnedSubject(supabase, userId, input.subjectId) : true,
    input.questId ? getOwnedQuest(supabase, userId, input.questId) : true,
    input.projectId ? getOwnedProject(supabase, userId, input.projectId) : true,
  ])
  if (!owned.every(Boolean)) finish('/learning', 'record-not-found')

  const { data: timerId, error } = await supabase.rpc('lifeos_focus_start', {
    p_kind: input.kind,
    p_subject_id: input.subjectId,
    p_quest_id: input.questId,
    p_project_id: input.projectId,
    p_topic: input.topic,
    p_session_type: input.sessionType,
    p_mode: input.mode,
    p_focus_minutes: input.focusMinutes,
    p_break_minutes: input.breakMinutes,
    p_earlier_minutes: input.earlierMinutes,
  })
  if (error) finish('/learning', 'save-failed')
  finish('/learning', timerId ? 'focus-started' : 'focus-already-running')
}

/** Starts the timer for a to-do from Today. It answers in place, like the bar's own buttons. */
export async function startTaskFocusAction(input: { taskId: string }): Promise<FocusReply> {
  const parsed = startTaskInputSchema.safeParse(input)
  if (!parsed.success) return answer('failed', 'focus-invalid')
  const session = await getCommandSession()
  if (!session.ok) return notStarted(session)
  const { supabase, userId } = session
  const { data: task, error } = await supabase.from('tasks').select('title,subject_id').eq('id', parsed.data.taskId).eq('user_id', userId).maybeSingle()
  if (error) return answer('failed', 'save-failed')
  if (!task) return answer('failed', 'record-not-found')
  return startStopwatch(session, task.subject_id, String(task.title).slice(0, FOCUS_LIMITS.topic).trim())
}

/** Starts the timer from the top bar without asking what it is for. The subject is asked after the stop. */
export async function startQuickFocusAction(): Promise<FocusReply> {
  const session = await getCommandSession()
  return session.ok ? startStopwatch(session, null, null) : notStarted(session)
}

type SignedIn = Extract<CommandSession, { ok: true }>

const notStarted = ({ reason }: Extract<CommandSession, { ok: false }>) => failed(reason === 'signed-out'
  ? 'You are signed out, so the timer did not start. Sign in from another tab, then try again.'
  : 'Could not check that you are signed in, so the timer did not start. Try again.')

async function startStopwatch({ supabase, userId }: SignedIn, subjectId: string | null, topic: string | null): Promise<FocusReply> {
  const { data: timerId, error } = await supabase.rpc('lifeos_focus_start', {
    p_kind: 'study',
    p_subject_id: subjectId,
    p_quest_id: null,
    p_project_id: null,
    p_topic: topic,
    p_session_type: 'study',
    p_mode: 'stopwatch',
    p_focus_minutes: FOCUS_DEFAULTS.focus,
    p_break_minutes: FOCUS_DEFAULTS.break,
    p_earlier_minutes: 0,
  })
  if (error) return answer('failed', 'save-failed')
  const snapshot = await readFocusTimer(supabase, userId)
  return timerId ? answer('started', 'focus-started', snapshot) : answer('already_running', 'focus-already-running', snapshot)
}

const answer = (status: FocusReply['status'], notice: string, snapshot: FocusSnapshot | null = null, minutes: number | null = null): FocusReply =>
  ({ status, text: resolveNotice(notice)?.text ?? '', minutes, snapshot })
const failed = (text: string): FocusReply => ({ status: 'failed', text, minutes: null, snapshot: null })
const noTimer = (): FocusSnapshot => ({ timer: null, at: Date.now() })

const missing = async ({ supabase, userId }: SignedIn) => answer('missing', 'focus-missing', await readFocusTimer(supabase, userId))

async function signedIn(run: (session: SignedIn) => Promise<FocusReply>): Promise<FocusReply> {
  const session = await getCommandSession()
  if (session.ok) return run(session)
  return failed(session.reason === 'signed-out'
    ? 'You are signed out. Your time is safe; sign in from another tab, then try again.'
    : 'Could not check that you are signed in. Your time is safe; try again.')
}

/** The timer for the bar on every page. Null when it could not be read, which the bar ignores. */
export async function loadFocusAction(): Promise<FocusSnapshot | null> {
  const session = await getCommandSession()
  return session.ok ? readFocusTimer(session.supabase, session.userId) : null
}

export async function setFocusRunningAction(input: { timerId: string; running: boolean }): Promise<FocusReply> {
  const parsed = runningInputSchema.safeParse(input)
  if (!parsed.success) return answer('failed', 'focus-invalid')
  return signedIn(async (session) => {
    const { error } = await session.supabase.rpc('lifeos_focus_set_running', { p_timer_id: parsed.data.timerId, p_running: parsed.data.running })
    const snapshot = error ? null : await readFocusTimer(session.supabase, session.userId)
    if (!snapshot) return answer('failed', 'save-failed')
    // The function also answers false when another device already paused or continued it, which is what was asked for.
    return snapshot.timer?.id === parsed.data.timerId
      ? answer('updated', parsed.data.running ? 'focus-resumed' : 'focus-paused', snapshot)
      : answer('missing', 'focus-missing', snapshot)
  })
}

/** The question for a study session that belongs to nothing yet. Null for any other session, or when it can't be read. */
async function subjectQuestion({ supabase, userId }: SignedIn, sessionId: string): Promise<SubjectQuestion | null> {
  const { data } = await supabase.from('active_learning_sessions').select('topic,subject_id,quest_id').eq('id', sessionId).eq('user_id', userId).maybeSingle()
  if (!data || data.subject_id || data.quest_id) return null
  const subjects = await getSubjectOptions(supabase, userId)
  return { sessionId, subjects, guess: guessSubject(data.topic ?? '', subjects) }
}

/** Stops the timer and saves it. `minutes` is the real length, once the user has confirmed it. */
export async function finishFocusAction(input: { timerId: string; minutes?: number | null }): Promise<FocusReply> {
  const parsed = finishInputSchema.safeParse(input)
  if (!parsed.success) return answer('failed', 'focus-invalid')
  return signedIn(async (session) => {
    const { data, error } = await session.supabase.rpc('lifeos_focus_finish', { p_timer_id: parsed.data.timerId, p_minutes: parsed.data.minutes, p_notes: null })
    // A refusal from the database has a code. Without one the reply was lost, and the session may have been saved.
    if (error) return error.code ? answer('failed', 'focus-stop-failed') : { ...failed('No answer from the database. Your time is safe; try again.'), status: 'unknown' }
    const result = data as { status?: string; minutes?: number; session_id?: string } | null
    switch (result?.status) {
      case 'saved':
        for (const path of ['/learning', '/professional', '/academic', '/quests', '/planner', '/analytics']) revalidatePath(path, 'layout')
        revalidatePath('/')
        return {
          ...answer('saved', 'focus-saved', noTimer(), result.minutes ?? null),
          ...(result.session_id ? { question: await subjectQuestion(session, result.session_id) } : {}),
        }
      case 'missing': return missing(session)
      case 'too_short': return answer('too_short', 'focus-too-short', await readFocusTimer(session.supabase, session.userId))
      case 'confirm_length': return answer('confirm_length', 'focus-confirm-length', await readFocusTimer(session.supabase, session.userId), result.minutes ?? null)
      default: return answer('failed', 'focus-stop-failed')
    }
  })
}

export async function discardFocusAction(input: { timerId: string }): Promise<FocusReply> {
  const parsed = timerIdSchema.safeParse(input)
  if (!parsed.success) return answer('failed', 'focus-invalid')
  return signedIn(async (session) => {
    const { data, error } = await session.supabase.rpc('lifeos_focus_discard', { p_timer_id: parsed.data.timerId })
    if (error) return answer('failed', 'save-failed')
    if (!data) return missing(session)
    revalidatePath('/learning', 'layout')
    return answer('discarded', 'focus-discarded', noTimer())
  })
}
