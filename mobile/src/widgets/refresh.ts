import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget'
import { getDashboardData } from '@/features/dashboard/dashboard-service'
import { saveHabitCheckInAction } from '@/features/habits/habit-actions'
import { setTaskStatusAction } from '@/features/tasks/task-actions'
import { clock } from '../data/clock'
import { loadGoals } from '../data/goals'
import { loadOpenTasks } from '../data/open-tasks'
import { loadReminders } from '../data/reminders'
import { remindersOn, setReminders } from '../platform/reminders'
import { runAction } from '../platform/run-action'
import { createClient } from '../platform/supabase-server'
import { openSession } from '../session'
import { drawList, drawQuickAdd } from './list-widget'
import { goalsState, habitsState, todayState, weekState, type ListState } from './models'

type Client = Awaited<ReturnType<typeof createClient>>
type ListWidget = { title: string; page: string; read: (client: Client, userId: string, heightDp: number) => Promise<ListState> }

async function dashboard(client: Client, userId: string) {
  const data = await getDashboardData(client, userId)
  if (data.hasLoadError) throw new Error('The overview could not be read.')
  return data
}

/** The names are the ones in app.json. */
const LISTS: Record<string, ListWidget> = {
  Today: { title: 'Today', page: 'tasks', read: async (_client, _userId, height) => todayState((await loadOpenTasks()).groups, height) },
  Habits: { title: 'Habits', page: 'habits', read: async (client, userId, height) => habitsState(await dashboard(client, userId), height) },
  Week: { title: 'This week', page: 'analytics', read: async (client, userId, height) => weekState(await dashboard(client, userId), height) },
  Goals: {
    title: 'Goals', page: 'goals', read: async (client, userId, height) => {
      const { goals, hasLoadError } = await loadGoals(client, userId, 'active')
      if (hasLoadError) throw new Error('The goals could not be read.')
      return goalsState(goals, height)
    },
  },
}

async function draw(name: string, heightDp: number) {
  const list = LISTS[name]
  if (!list) return drawQuickAdd()
  let state: ListState
  try {
    const session = await openSession()
    state = session ? await list.read(await createClient(), session.user.id, heightDp) : { kind: 'signed-out' }
  } catch {
    state = { kind: 'unavailable' }
  }
  return drawList(list.title, list.page, state)
}

async function refreshReminders(): Promise<void> {
  const session = await openSession()
  if (session && (await remindersOn())) await setReminders(await loadReminders(await createClient(), session.user.id))
}

/** Brings the widgets and reminders up to date after a change in the app. A problem here never breaks the app. */
export async function refreshOutside(): Promise<void> {
  await Promise.all([
    ...Object.keys(LISTS).map((widgetName) => requestWidgetUpdate({ widgetName, renderWidget: ({ height }) => draw(widgetName, height) })
      .catch((error: unknown) => console.warn(`The ${widgetName} widget was not updated.`, error))),
    refreshReminders().catch((error: unknown) => console.warn('The reminders were not updated.', error)),
  ])
}

let soon: ReturnType<typeof setTimeout> | undefined
/** The same, once a run of changes such as a sync has settled. */
export function refreshOutsideSoon(): void {
  clearTimeout(soon)
  soon = setTimeout(() => void refreshOutside(), 500)
}

/** A tick on a widget, saved like a tick in the app. */
async function tick(action: string | undefined, id: string, client: Client, userId: string): Promise<void> {
  if (action === 'COMPLETE_TASK') await runAction(setTaskStatusAction, { taskId: id, intent: 'complete' })
  if (action === 'CHECK_HABIT') await runAction(saveHabitCheckInAction, { habitId: id, logDate: (await clock(client, userId)).today, origin: 'overview', mode: 'complete', value: '', note: '' })
}

/** Runs in the background, with the app closed, when Android wants a widget drawn or a box is tapped. */
export async function handleWidget({ widgetAction, widgetInfo, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  if (widgetAction === 'WIDGET_DELETED') return
  const { widgetName, height } = widgetInfo
  if (!LISTS[widgetName]) return renderWidget(drawQuickAdd())
  const session = await openSession().catch(() => null)
  const ticked = session && widgetAction === 'WIDGET_CLICK' && typeof clickActionData?.id === 'string' ? clickActionData.id : null
  // The list is read again below, so something that could not be saved is still shown as open.
  if (session && ticked) await tick(clickAction, ticked, await createClient(), session.user.id).catch(() => undefined)
  // Drawn from the phone's data first, so a tap answers at once; then again with anything new from the server.
  renderWidget(await draw(widgetName, height))
  const result = await session?.sync().catch(() => null)
  if (result && result.state !== 'offline') renderWidget(await draw(widgetName, height))
  // The other widgets show the same records.
  if (ticked) await refreshOutside()
}
