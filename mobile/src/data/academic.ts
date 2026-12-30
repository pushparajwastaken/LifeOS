// What the Academic screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { ACADEMIC_LIMITS, SUBJECT_COLORS, isDue, type SubjectColor } from '@/features/academic/academic-domain'
import { getAcademicOverview, getSubjectDetail, type RevisionRow, type SubjectRow, type TopicRow } from '@/features/academic/academic-service'
import { plural } from '@/features/pillars/pillar-domain'
import { clock, moment } from './clock'
import type { FormField } from './form-fields'
import { linkOptions } from './learning'

export async function loadAcademic(client: SupabaseClient, userId: string) {
  const now = await clock(client, userId)
  return { ...(await getAcademicOverview(client, userId, now.today, now.timeZone)), ...now }
}
export const loadSubject = async (client: SupabaseClient, userId: string, subjectId: string) => ({ detail: await getSubjectDetail(client, userId, subjectId), ...(await clock(client, userId)) })

/** The website's subject colours. They are written there as oklch, which Android cannot draw. */
export const SUBJECT_HEX: Record<SubjectColor, string> = { sage: '#5d9669', sky: '#408fba', amber: '#d49838', rose: '#c8626d', violet: '#806ab9', slate: '#6a727d' }

const topicChoice = (topics: readonly TopicRow[]): FormField[] => topics.length
  ? [{ name: 'topicId', label: 'Topic', kind: 'choice', options: linkOptions('No topic', topics.map(({ id, name }) => ({ id, title: name }))) }] : []

export const subjectFields = (subject?: SubjectRow): FormField[] => [
  { name: 'name', label: 'Subject', required: true, max: ACADEMIC_LIMITS.subject, placeholder: 'Linear algebra', value: subject?.name ?? '' },
  { name: 'color', label: 'Colour', kind: 'choice', options: SUBJECT_COLORS.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })), value: subject?.color ?? 'sage' },
]
export const topicFields: FormField[] = [{ name: 'name', label: 'Topic', required: true, max: ACADEMIC_LIMITS.topic }]
export const cardFields = (topics: readonly TopicRow[]): FormField[] => [{ name: 'title', label: 'Question or fact', required: true, max: ACADEMIC_LIMITS.revision, placeholder: 'What is an eigenvector?' }, ...topicChoice(topics)]
export const assessmentFields = (today: string): FormField[] => [
  { name: 'title', label: 'Test or quiz', required: true, max: ACADEMIC_LIMITS.assessment }, { name: 'date', label: 'Date', kind: 'date', required: true, value: today },
  { name: 'score', label: 'Score', kind: 'number', required: true, max: 10 }, { name: 'maxScore', label: 'Out of', kind: 'number', required: true, max: 10, value: '100' },
  { name: 'questions', label: 'Questions (optional)', kind: 'number', max: 5 }, { name: 'notes', label: 'Notes', max: ACADEMIC_LIMITS.notes },
]
export const mistakeFields = (topics: readonly TopicRow[]): FormField[] => [
  { name: 'prompt', label: 'What went wrong', kind: 'long', required: true, max: ACADEMIC_LIMITS.prompt }, { name: 'correction', label: 'The correct idea (optional)', kind: 'long', max: ACADEMIC_LIMITS.correction },
  ...topicChoice(topics),
]

export function cardState(card: RevisionRow, now: Date, timeZone: string): string {
  if (card.status !== 'active') return card.status === 'mastered' ? 'Mastered' : 'Paused'
  if (!card.next_review_at) return 'New card'
  if (isDue(card, now)) return 'Due now'
  return `Due ${moment(card.next_review_at, timeZone, { month: 'short', day: 'numeric' })}, every ${plural(card.interval_days, 'day')}`
}
