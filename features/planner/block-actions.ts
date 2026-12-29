'use server'

import { actionSession, field, finisher, isUuid, localClock, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import { isDateKey, parsePlannerDate } from './planner-domain'
import { BLOCK_LIMITS, blockInputSchema, blockInputToRow, blockLanding, occursOn, timelineHref, type BlockInput, type PlanBlock } from './timeline-domain'
import { BLOCK_COLUMNS, toBlock, type BlockRow } from './timeline-service'

const finish: Finish = finisher('/planner')
const TIMELINE = '/planner?view=timeline'

function parseBlock(formData: FormData, today: string): BlockInput | null {
  const parsed = blockInputSchema.safeParse({
    title: field(formData, 'title'),
    date: field(formData, 'date'),
    time: field(formData, 'time'),
    minutes: field(formData, 'minutes'),
    subjectId: field(formData, 'subjectId'),
    taskId: field(formData, 'taskId'),
    repeatDays: formData.getAll('repeatDays'),
    repeatUntil: field(formData, 'repeatUntil'),
  })
  if (!parsed.success) return null
  // The planner cannot open days more than a year away, so a block there could never be seen or removed.
  const landing = blockLanding({ ...parsed.data, skippedDates: [] }, today)
  return parsePlannerDate(landing, today) === landing ? parsed.data : null
}

/** Null when the chosen subject and task belong to the user, otherwise the notice to end with. */
async function linkProblem({ supabase, userId }: ActionSession, input: BlockInput): Promise<string | null> {
  const [subject, task] = await Promise.all([
    input.subjectId ? supabase.from('subjects').select('id').eq('id', input.subjectId).eq('user_id', userId).maybeSingle() : null,
    input.taskId ? supabase.from('tasks').select('id').eq('id', input.taskId).eq('user_id', userId).maybeSingle() : null,
  ])
  if (subject?.error || task?.error) return 'save-failed'
  return (subject && !subject.data) || (task && !task.data) ? 'record-not-found' : null
}

/**
 * Changes a block based on its current state. The update applies only if the block is still as it was read, so two
 * changes at the same time cannot undo each other. `change` returns the columns to save, or a notice to stop with.
 */
async function changeBlock({ supabase, userId }: ActionSession, blockId: string, change: (block: PlanBlock) => Record<string, unknown> | string): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: row, error } = await supabase.from('plan_blocks').select(`${BLOCK_COLUMNS},updated_at`).eq('id', blockId).eq('user_id', userId).maybeSingle()
    if (error) return 'save-failed'
    if (!row) return 'record-not-found'
    const current = row as BlockRow & { updated_at: string }
    const values = change(toBlock(current))
    if (typeof values === 'string') return values
    const saved = await supabase.from('plan_blocks').update(values).eq('id', blockId).eq('user_id', userId).eq('updated_at', current.updated_at).select('id').maybeSingle()
    if (saved.error) return 'save-failed'
    if (saved.data) return null
  }
  return 'save-failed'
}

export async function addBlockAction(formData: FormData): Promise<void> {
  const session = await actionSession()
  const { today } = await localClock(session, TIMELINE)
  const viewed = parsePlannerDate(field(formData, 'viewDate'), today)
  const input = parseBlock(formData, today)
  if (!input) finish(timelineHref(viewed, today), 'block-invalid')
  const problem = await linkProblem(session, input)
  if (problem) finish(timelineHref(viewed, today), problem)
  const { error } = await session.supabase.from('plan_blocks').insert({ user_id: session.userId, ...blockInputToRow(input) })
  if (error) finish(timelineHref(viewed, today), 'save-failed')
  finish(timelineHref(blockLanding({ ...input, skippedDates: [] }, viewed), today), 'block-added')
}

/** Saves a block. For a repeating block this changes every day of the series. */
export async function updateBlockAction(formData: FormData): Promise<void> {
  const session = await actionSession()
  const { today } = await localClock(session, TIMELINE)
  const viewed = parsePlannerDate(field(formData, 'viewDate'), today)
  const blockId = field(formData, 'blockId')
  if (!isUuid(blockId)) finish(timelineHref(viewed, today), 'record-not-found')
  const input = parseBlock(formData, today)
  if (!input) finish(timelineHref(viewed, today, blockId), 'block-invalid')
  const problem = await linkProblem(session, input) ?? await changeBlock(session, blockId, (block) => ({
    ...blockInputToRow(input),
    // A skipped day that is no longer part of the series has no meaning, and would use up the limit.
    skipped_dates: input.repeatDays ? block.skippedDates.filter((date) => occursOn({ ...input, skippedDates: [] }, date)) : [],
  }))
  if (problem) finish(timelineHref(viewed, today), problem)
  finish(timelineHref(blockLanding({ ...input, skippedDates: [] }, viewed), today), 'block-updated')
}

/** The session, block, day and return path for a change to one day of a series. */
async function dayOfSeries(formData: FormData) {
  const session = await actionSession()
  const { today } = await localClock(session, TIMELINE)
  const date = field(formData, 'date')
  const path = timelineHref(parsePlannerDate(date, today), today)
  const blockId = field(formData, 'blockId')
  if (!isUuid(blockId) || !isDateKey(date)) finish(path, 'record-not-found')
  return { session, blockId, date, path }
}

const inSeries = (block: PlanBlock, date: string) => block.repeatDays !== null && occursOn({ ...block, skippedDates: [] }, date)

/** Leaves out one day of a repeating block. */
export async function skipBlockDayAction(formData: FormData): Promise<void> {
  const { session, blockId, date, path } = await dayOfSeries(formData)
  const problem = await changeBlock(session, blockId, (block) => {
    if (!inSeries(block, date)) return 'record-not-found'
    if (block.skippedDates.includes(date)) return 'block-skipped'
    if (block.skippedDates.length >= BLOCK_LIMITS.skippedDates) return 'save-failed'
    return { skipped_dates: [...block.skippedDates, date] }
  })
  finish(path, problem ?? 'block-skipped')
}

/** Puts a skipped day back into its series. */
export async function restoreBlockDayAction(formData: FormData): Promise<void> {
  const { session, blockId, date, path } = await dayOfSeries(formData)
  const problem = await changeBlock(session, blockId, (block) => {
    if (!inSeries(block, date)) return 'record-not-found'
    if (!block.skippedDates.includes(date)) return 'block-updated'
    return { skipped_dates: block.skippedDates.filter((skipped) => skipped !== date) }
  })
  finish(path, problem ?? 'block-updated')
}

/** Deletes a block. For a repeating block this removes every day of the series. */
export async function deleteBlockAction(formData: FormData): Promise<void> {
  const session = await actionSession()
  const { today } = await localClock(session, TIMELINE)
  const viewed = parsePlannerDate(field(formData, 'viewDate'), today)
  const blockId = field(formData, 'blockId')
  if (!isUuid(blockId)) finish(timelineHref(viewed, today), 'record-not-found')
  if (field(formData, 'confirm') !== 'delete') finish(timelineHref(viewed, today, blockId), 'delete-confirm')
  const { data, error } = await session.supabase.from('plan_blocks').delete().eq('id', blockId).eq('user_id', session.userId).select('id').maybeSingle()
  finish(timelineHref(viewed, today), error ? 'save-failed' : data ? 'block-deleted' : 'record-not-found')
}
