// What the learning screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { SESSION_LIMITS, SESSION_PILLARS, SESSION_TYPES, SESSION_TYPE_LABELS, formatDuration, utcToZonedParts } from '@/features/learning/learning-domain'
import { getLearningLogData, type QuestOption, type SessionRow, type SessionView } from '@/features/learning/learning-service'
import { QUEST_PILLAR_LABELS } from '@/features/quests/quest-domain'
import { clock, moment } from './clock'
import { asText, optionsFrom, type FormField, type Option } from './form-fields'

type Named = { id: string; title: string }

export async function loadLearning(client: SupabaseClient, userId: string) {
  const now = await clock(client, userId)
  return { ...(await getLearningLogData(client, userId, now.timeZone)), ...now }
}

/** Choices for a linked record. One that is saved but no longer offered stays chosen instead of being dropped. */
export function linkOptions(none: string, items: readonly Named[], saved?: string | null): Option[] {
  const options = [{ value: '', label: none }, ...items.map(({ id, title }) => ({ value: id, label: title }))]
  return saved && !items.some(({ id }) => id === saved) ? [...options, { value: saved, label: 'Current one (keep)' }] : options
}

/** `fixed` leaves out the link that is already known, on a quest's or a resource's own page. */
export function sessionFields({ timeZone, today, nowTime, quests = [], resources = [], session, fixed }: {
  timeZone: string; today: string; nowTime: string; quests?: readonly QuestOption[]; resources?: readonly Named[]; session?: SessionRow; fixed?: 'quest' | 'resource'
}): FormField[] {
  const start = session ? utcToZonedParts(session.started_at, timeZone) : { date: today, time: nowTime }
  const fields: Array<FormField | null> = [
    fixed === 'quest' ? null : { name: 'questId', label: 'Side quest', kind: 'choice', options: linkOptions('No quest', quests, session?.quest_id), value: asText(session?.quest_id) },
    fixed === 'resource' ? null : { name: 'resourceId', label: 'Resource', kind: 'choice', options: linkOptions('No resource', resources, session?.resource_id), value: asText(session?.resource_id) },
    { name: 'topic', label: 'Topic', max: SESSION_LIMITS.topic, placeholder: fixed === 'quest' ? 'Optional' : 'Needed without a quest', value: asText(session?.topic) },
    { name: 'sessionType', label: 'Type', kind: 'choice', options: optionsFrom(SESSION_TYPES, SESSION_TYPE_LABELS), value: session?.session_type ?? 'study' },
    fixed === 'quest' ? null : { name: 'pillar', label: 'Pillar', kind: 'choice', options: [{ value: '', label: 'Not set' }, ...optionsFrom(SESSION_PILLARS, QUEST_PILLAR_LABELS)], value: asText(session?.pillar), hint: 'A quest session uses the quest’s pillar.' },
    { name: 'date', label: 'Date', kind: 'date', required: true, value: start.date },
    { name: 'time', label: 'Start time', kind: 'time', required: true, value: start.time },
    { name: 'durationMinutes', label: 'Duration (minutes)', kind: 'number', required: true, max: 4, value: asText(session?.duration_minutes) },
    { name: 'notes', label: 'Notes', kind: 'long', max: SESSION_LIMITS.notes, placeholder: 'What did you work on?', value: asText(session?.notes) },
  ]
  return fields.filter((field) => field !== null)
}

export const sessionTitle = ({ topic, questTitle }: Pick<SessionView, 'topic' | 'questTitle'>) => topic || questTitle || 'Learning session'
export const sessionDetail = (session: SessionView, timeZone: string) => [
  formatDuration(session.minutes), SESSION_TYPE_LABELS[session.session_type], moment(session.started_at, timeZone), session.topic && session.questTitle ? session.questTitle : null,
  session.resourceTitle ? `with ${session.resourceTitle}` : null,
].filter(Boolean).join(', ')
