// What the Professional screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { DSA_DIFFICULTIES, DSA_OUTCOMES, DSA_OUTCOME_LABELS, PRIORITIES, PROFESSIONAL_LIMITS } from '@/features/professional/professional-domain'
import { getProfessionalData, getProjectDetail, type MilestoneRow, type ProjectRow } from '@/features/professional/professional-service'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'
import { linkOptions } from './learning'

export async function loadProfessional(client: SupabaseClient, userId: string) {
  const now = await clock(client, userId)
  return { ...(await getProfessionalData(client, userId, now.today, now.timeZone)), ...now }
}
export const loadProject = async (client: SupabaseClient, userId: string, projectId: string) => ({ detail: await getProjectDetail(client, userId, projectId), ...(await clock(client, userId)) })

export const capital = (word: string) => word[0].toUpperCase() + word.slice(1)
const capitals = (words: readonly string[]) => words.map((value) => ({ value, label: capital(value) }))

type Now = { today: string; nowTime: string }
/** Without `projects` the form is on a project's own page, where the project is already known. */
const projectChoice = (projects?: readonly ProjectRow[]): FormField[] => projects
  ? [{ name: 'projectId', label: 'Project', kind: 'choice', options: linkOptions('No project', projects.filter(({ status }) => status === 'active').map(({ id, name }) => ({ id, title: name }))) }] : []

export const projectFields = (today: string, project?: ProjectRow): FormField[] => [
  { name: 'name', label: 'Project', required: true, max: PROFESSIONAL_LIMITS.name, value: asText(project?.name) },
  { name: 'startedOn', label: 'Started', kind: 'date', value: project ? asText(project.started_on) : today },
  { name: 'dueOn', label: 'Due (optional)', kind: 'date', value: asText(project?.due_on) },
  { name: 'repositoryUrl', label: 'Repository or link (optional)', kind: 'link', max: 2048, placeholder: 'https://', value: asText(project?.repository_url) },
  { name: 'description', label: 'What it is', kind: 'long', max: PROFESSIONAL_LIMITS.description, value: asText(project?.description) },
]
export const codingFields = ({ today, nowTime }: Now, projects?: readonly ProjectRow[]): FormField[] => [
  { name: 'minutes', label: 'Minutes', kind: 'number', required: true, max: 4 }, ...projectChoice(projects),
  { name: 'date', label: 'Date', kind: 'date', required: true, value: today }, { name: 'time', label: 'Start time', kind: 'time', value: nowTime },
  { name: 'notes', label: 'What you worked on', max: PROFESSIONAL_LIMITS.notes },
]
export const shippedFields = ({ today }: Now, projects?: readonly ProjectRow[]): FormField[] => [
  { name: 'title', label: 'What shipped', required: true, max: PROFESSIONAL_LIMITS.shipped }, ...projectChoice(projects),
  { name: 'date', label: 'Date', kind: 'date', required: true, value: today }, { name: 'description', label: 'Details (optional)', kind: 'long', max: PROFESSIONAL_LIMITS.notes },
]
export const dsaFields = ({ today }: Now): FormField[] => [
  { name: 'problem', label: 'Problem', required: true, max: PROFESSIONAL_LIMITS.problem, placeholder: 'Two Sum' },
  { name: 'outcome', label: 'Outcome', kind: 'choice', options: optionsFrom(DSA_OUTCOMES, DSA_OUTCOME_LABELS), value: 'solved' },
  { name: 'difficulty', label: 'Difficulty', kind: 'choice', options: [{ value: '', label: 'Not set' }, ...capitals(DSA_DIFFICULTIES)] },
  { name: 'platform', label: 'Platform', max: PROFESSIONAL_LIMITS.platform, placeholder: 'LeetCode' }, { name: 'date', label: 'Date', kind: 'date', required: true, value: today },
  { name: 'url', label: 'Link (optional)', kind: 'link', max: 2048, placeholder: 'https://' }, { name: 'notes', label: 'Approach or takeaway', max: PROFESSIONAL_LIMITS.notes },
]
export const milestoneFields: FormField[] = [{ name: 'title', label: 'Milestone', required: true, max: PROFESSIONAL_LIMITS.milestone }, { name: 'dueOn', label: 'Due (optional)', kind: 'date' }]
export const projectTaskFields = (milestones: readonly MilestoneRow[]): FormField[] => [
  { name: 'title', label: 'Task', required: true, max: PROFESSIONAL_LIMITS.task }, { name: 'priority', label: 'Priority', kind: 'choice', options: capitals(PRIORITIES), value: 'medium' },
  ...(milestones.length ? [{ name: 'milestoneId', label: 'Milestone', kind: 'choice', options: linkOptions('No milestone', milestones) } satisfies FormField] : []),
]
