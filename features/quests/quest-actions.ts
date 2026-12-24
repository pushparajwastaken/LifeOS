'use server'

import { actionSession, field, finisher, isUuid, requireId, type Finish } from '@/features/pillars/pillar-actions-kit'
import {
  getQuestStatusUpdate,
  milestoneInputSchema,
  nextPosition,
  objectiveInputSchema,
  questInputSchema,
  questInputToRow,
  questStatusSchema,
} from './quest-domain'
import { getOwnedQuest } from './quest-service'

const finish: Finish = finisher('/quests', '/knowledge')

function questPath(questId?: string): string {
  return questId ? `/quests/${questId}` : '/quests'
}

function readQuestInput(formData: FormData) {
  return questInputSchema.safeParse({
    title: field(formData, 'title'),
    description: field(formData, 'description'),
    category: field(formData, 'category'),
    difficulty: field(formData, 'difficulty'),
    structure: field(formData, 'structure'),
    pillar: field(formData, 'pillar'),
    weeklyTargetMinutes: field(formData, 'weeklyTargetMinutes'),
    targetDate: field(formData, 'targetDate'),
  })
}

/** Validates the quest id and confirms the signed-in user owns it. */
async function requireOwnedQuest(formData: FormData) {
  const questId = requireId(formData, 'questId', '/quests')
  const context = await actionSession()
  const quest = await getOwnedQuest(context.supabase, context.userId, questId)
  if (!quest) finish('/quests', 'record-not-found')
  return { ...context, quest }
}

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export async function createQuestAction(formData: FormData): Promise<void> {
  const parsed = readQuestInput(formData)
  if (!parsed.success) finish('/quests', 'input-invalid')
  const { supabase, userId } = await actionSession()
  const { data, error } = await supabase
    .from('side_quests')
    .insert({ user_id: userId, ...questInputToRow(parsed.data) })
    .select('id')
    .single()
  if (error || !data) finish('/quests', 'save-failed')
  finish(questPath(data.id), 'quest-created')
}

export async function updateQuestAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const parsed = readQuestInput(formData)
  if (!parsed.success) finish(questPath(quest.id), 'input-invalid')
  const { data, error } = await supabase
    .from('side_quests')
    .update(questInputToRow(parsed.data))
    .eq('id', quest.id)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : 'quest-updated')
}

export async function setQuestStatusAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const target = questStatusSchema.safeParse(field(formData, 'status'))
  if (!target.success) finish(questPath(quest.id), 'invalid-transition')
  const update = getQuestStatusUpdate(quest, target.data, new Date())
  if (!update) finish(questPath(quest.id), 'invalid-transition')
  // Only apply the change if the status has not moved since the page was loaded.
  const { data, error } = await supabase
    .from('side_quests')
    .update(update)
    .eq('id', quest.id)
    .eq('user_id', userId)
    .eq('status', quest.status)
    .select('id')
    .maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : `quest-${target.data}`)
}

export async function deleteQuestAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  if (field(formData, 'confirm') !== 'delete') finish(questPath(quest.id), 'delete-unconfirmed')
  // Objectives, milestones and note links cascade; knowledge notes themselves are kept.
  const { data, error } = await supabase
    .from('side_quests')
    .delete()
    .eq('id', quest.id)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()
  if (error || !data) finish(questPath(quest.id), 'save-failed')
  finish('/quests', 'quest-deleted')
}

// ---------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------

export async function addObjectiveAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const parsed = objectiveInputSchema.safeParse({ title: field(formData, 'title') })
  if (!parsed.success) finish(questPath(quest.id), 'input-invalid')
  const { data: existing } = await supabase.from('quest_objectives').select('position').eq('quest_id', quest.id).eq('user_id', userId)
  const { error } = await supabase.from('quest_objectives').insert({
    user_id: userId,
    quest_id: quest.id,
    title: parsed.data.title,
    position: nextPosition(existing ?? []),
  })
  finish(questPath(quest.id), error ? 'save-failed' : 'objective-added')
}

export async function updateObjectiveAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const objectiveId = field(formData, 'objectiveId')
  const parsed = objectiveInputSchema.safeParse({ title: field(formData, 'title') })
  if (!isUuid(objectiveId) || !parsed.success) finish(questPath(quest.id), 'input-invalid')
  const { data, error } = await supabase.from('quest_objectives').update({ title: parsed.data.title })
    .eq('id', objectiveId).eq('quest_id', quest.id).eq('user_id', userId).select('id').maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : 'objective-updated')
}

export async function toggleObjectiveAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const objectiveId = requireId(formData, 'objectiveId', questPath(quest.id))
  const achieved = field(formData, 'achieved') === 'true'
  const { data, error } = await supabase.from('quest_objectives')
    .update({ achieved_at: achieved ? new Date().toISOString() : null })
    .eq('id', objectiveId).eq('quest_id', quest.id).eq('user_id', userId).select('id').maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : achieved ? 'objective-achieved' : 'objective-reopened')
}

export async function deleteObjectiveAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const objectiveId = requireId(formData, 'objectiveId', questPath(quest.id))
  const { data, error } = await supabase.from('quest_objectives').delete()
    .eq('id', objectiveId).eq('quest_id', quest.id).eq('user_id', userId).select('id').maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : 'objective-deleted')
}

// ---------------------------------------------------------------------------
// Milestones
// ---------------------------------------------------------------------------

function readMilestoneInput(formData: FormData) {
  return milestoneInputSchema.safeParse({
    title: field(formData, 'title'),
    description: field(formData, 'description'),
    dueOn: field(formData, 'dueOn'),
  })
}

export async function addMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const parsed = readMilestoneInput(formData)
  if (!parsed.success) finish(questPath(quest.id), 'input-invalid')
  const { data: existing } = await supabase.from('quest_milestones').select('position').eq('quest_id', quest.id).eq('user_id', userId)
  const { error } = await supabase.from('quest_milestones').insert({
    user_id: userId,
    quest_id: quest.id,
    title: parsed.data.title,
    description: parsed.data.description,
    due_on: parsed.data.dueOn,
    position: nextPosition(existing ?? []),
  })
  finish(questPath(quest.id), error ? 'save-failed' : 'milestone-added')
}

export async function updateMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const milestoneId = field(formData, 'milestoneId')
  const parsed = readMilestoneInput(formData)
  if (!isUuid(milestoneId) || !parsed.success) finish(questPath(quest.id), 'input-invalid')
  const { data, error } = await supabase.from('quest_milestones')
    .update({ title: parsed.data.title, description: parsed.data.description, due_on: parsed.data.dueOn })
    .eq('id', milestoneId).eq('quest_id', quest.id).eq('user_id', userId).select('id').maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : 'milestone-updated')
}

export async function toggleMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const milestoneId = requireId(formData, 'milestoneId', questPath(quest.id))
  const completed = field(formData, 'completed') === 'true'
  const { data, error } = await supabase.from('quest_milestones')
    .update({ completed_at: completed ? new Date().toISOString() : null })
    .eq('id', milestoneId).eq('quest_id', quest.id).eq('user_id', userId).select('id').maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : completed ? 'milestone-completed' : 'milestone-reopened')
}

export async function deleteMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, quest } = await requireOwnedQuest(formData)
  const milestoneId = requireId(formData, 'milestoneId', questPath(quest.id))
  const { data, error } = await supabase.from('quest_milestones').delete()
    .eq('id', milestoneId).eq('quest_id', quest.id).eq('user_id', userId).select('id').maybeSingle()
  finish(questPath(quest.id), error || !data ? 'save-failed' : 'milestone-deleted')
}
