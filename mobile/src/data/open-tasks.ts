import { getLocalDateKey } from '@/features/habits/habit-domain'
import { DUE_GROUP_LABELS, groupOpenTasks } from '@/features/tasks/task-domain'
import { getTasksPageData } from '@/features/tasks/task-service'
import { requireProfile } from '@/lib/profile'
import { createClient } from '../platform/supabase-server'

export type OpenTasks = Awaited<ReturnType<typeof loadOpenTasks>>

/** Open tasks in the website's own groups and order. Throws when they can't be read, so an empty list means none. */
export async function loadOpenTasks() {
  const client = await createClient()
  const { data: { user }, error } = await client.auth.getUser()
  if (!user) throw error ?? new Error('Not signed in.')
  const { timeZone } = await requireProfile(client, user.id)
  const page = await getTasksPageData(client, user.id, { view: 'open', pillar: null, query: null }, timeZone)
  if (page.hasLoadError) throw new Error('The tasks could not be read.')
  const now = new Date()
  return {
    openCount: page.counts.open,
    groups: groupOpenTasks(page.tasks, getLocalDateKey(now, timeZone), now).map((group) => ({ ...group, label: DUE_GROUP_LABELS[group.id] })),
  }
}
