// What the Side quests screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { getQuestSessionSummary } from '@/features/learning/learning-service'
import {
  QUEST_DIFFICULTIES, QUEST_DIFFICULTY_LABELS, QUEST_LIMITS, QUEST_PILLARS, QUEST_PILLAR_LABELS, QUEST_STATUSES, QUEST_STATUS_LABELS, QUEST_STRUCTURES, QUEST_STRUCTURE_LABELS,
  type QuestFilter, type QuestProgress, type QuestStatus,
} from '@/features/quests/quest-domain'
import { getQuestDetailData, getQuestListData, type Quest, type QuestMilestone } from '@/features/quests/quest-service'
import { getQuestResources } from '@/features/resources/resource-service'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'

export const QUEST_FILTERS: Array<{ value: QuestFilter; label: string }> = [{ value: 'all', label: 'All' }, ...QUEST_STATUSES.map((value) => ({ value, label: QUEST_STATUS_LABELS[value] }))]
export const loadQuests = (client: SupabaseClient, userId: string) => getQuestListData(client, userId, 'all')
export async function loadQuest(client: SupabaseClient, userId: string, questId: string) {
  const [now, detail] = await Promise.all([clock(client, userId), getQuestDetailData(client, userId, questId)])
  if (!detail) return { ...now, detail: null }
  const [sessions, resources] = await Promise.all([getQuestSessionSummary(client, userId, questId, detail.quest.title, now.timeZone), getQuestResources(client, userId, questId)])
  return { ...now, detail: { ...detail, sessions, resources } }
}

export const questFields = (quest?: Quest): FormField[] => [
  { name: 'title', label: 'What do you want to become capable of?', required: true, max: QUEST_LIMITS.title, placeholder: 'Computer architecture', value: asText(quest?.title) },
  { name: 'description', label: 'Description', kind: 'long', max: QUEST_LIMITS.description, value: asText(quest?.description) },
  { name: 'structure', label: 'Structure', kind: 'choice', options: optionsFrom(QUEST_STRUCTURES, QUEST_STRUCTURE_LABELS), value: quest?.structure ?? 'exploratory', hint: 'Structured quests show milestone progress. Exploratory quests have no percentage.' },
  { name: 'pillar', label: 'Pillar', kind: 'choice', options: optionsFrom(QUEST_PILLARS, QUEST_PILLAR_LABELS), value: quest?.pillar ?? 'intellectual' },
  { name: 'category', label: 'Category', max: QUEST_LIMITS.category, placeholder: 'Systems', value: asText(quest?.category) },
  { name: 'difficulty', label: 'Difficulty', kind: 'choice', options: [{ value: '', label: 'Not set' }, ...optionsFrom(QUEST_DIFFICULTIES, QUEST_DIFFICULTY_LABELS)], value: asText(quest?.difficulty) },
  { name: 'weeklyTargetMinutes', label: 'Weekly learning target in minutes (optional)', kind: 'number', max: 5, value: asText(quest?.weekly_target_minutes) },
  { name: 'targetDate', label: 'Target date', kind: 'date', value: asText(quest?.target_date) },
]
export const objectiveFields = (title = ''): FormField[] => [{ name: 'title', label: 'Objective', required: true, max: QUEST_LIMITS.objectiveTitle, value: title }]
export const questMilestoneFields = (milestone?: QuestMilestone): FormField[] => [
  { name: 'title', label: 'Milestone', required: true, max: QUEST_LIMITS.milestoneTitle, value: asText(milestone?.title) },
  { name: 'description', label: 'Details', kind: 'long', max: QUEST_LIMITS.milestoneDescription, value: asText(milestone?.description) },
  { name: 'dueOn', label: 'Due date', kind: 'date', value: asText(milestone?.due_on) },
]

export function questProgressText(progress: QuestProgress): string {
  if (progress.kind === 'milestones') return progress.total ? `${progress.completed} of ${progress.total} milestones` : 'no milestones yet'
  return progress.objectivesTotal ? `${progress.objectivesAchieved} of ${progress.objectivesTotal} objectives` : 'open exploration'
}
export const moveLabel = (from: QuestStatus, to: QuestStatus) => to === 'active' ? (from === 'paused' ? 'Resume' : from === 'completed' ? 'Reopen' : 'Start')
  : to === 'completed' ? 'Mark completed' : to === 'paused' ? 'Pause' : 'Move to backlog'
