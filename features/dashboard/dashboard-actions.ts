'use server'

import { z } from 'zod'
import { actionSession, field, finisher, requireId, type Finish } from '@/features/pillars/pillar-actions-kit'
import { completeTask, type CompletionResult } from '@/features/tasks/task-recurrence-server'
import { DEFAULT_TASK_STATUS } from '@/features/tasks/task-status'

const taskSchema = z.object({
  title: z.string().trim().min(1).max(160),
  priority: z.enum(['low', 'medium', 'high']),
})

const finish: Finish = finisher('/')

const COMPLETION_NOTICES: Record<CompletionResult, string> = {
  completed: 'task-completed',
  repeated: 'task-completed-repeat',
  'repeat-failed': 'task-complete-repeat-failed',
  changed: 'task-unchanged',
  'not-found': 'record-not-found',
  failed: 'save-failed',
}

export async function createTaskAction(formData: FormData): Promise<void> {
  const parsed = taskSchema.safeParse({ title: field(formData, 'title'), priority: field(formData, 'priority') || 'medium' })
  if (!parsed.success) finish('/', 'input-required')

  const { supabase, userId } = await actionSession()
  const { error } = await supabase.from('tasks').insert({ user_id: userId, title: parsed.data.title, status: DEFAULT_TASK_STATUS, priority: parsed.data.priority })
  finish('/', error ? 'save-failed' : 'task-added')
}

export async function completeTaskAction(formData: FormData): Promise<void> {
  const taskId = requireId(formData, 'taskId', '/')
  const { supabase, userId } = await actionSession()
  finish('/', COMPLETION_NOTICES[await completeTask(supabase, userId, taskId)])
}
