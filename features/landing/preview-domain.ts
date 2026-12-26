// The sample day on the landing page and what its buttons do. Nothing here is saved or sent. Pure TypeScript (node:test loads it).

export type PreviewTask = { id: string; title: string; inProgress?: boolean; overdue?: boolean; due?: string; minutes?: number }
export type PreviewHabit = { id: string; name: string }

/** In the order Home shows them: the task you have started, then overdue, then by due date. */
export const PREVIEW_TASKS: readonly PreviewTask[] = [
  { id: 'receipt', title: 'Send the rent receipt', inProgress: true, due: 'Due today', minutes: 10 },
  { id: 'dentist', title: 'Book the dentist', overdue: true, minutes: 5 },
  { id: 'talk', title: 'Outline the talk', due: 'Due Friday', minutes: 45 },
  { id: 'library', title: 'Return library books', due: 'Due Saturday' },
]

export const PREVIEW_HABITS: readonly PreviewHabit[] = [
  { id: 'walk', name: 'Walk 30 minutes' },
  { id: 'read', name: 'Read 10 pages' },
  { id: 'stretch', name: 'Stretch' },
]

export const PREVIEW_GOALS = [
  { title: 'Run 5 km without stopping', ends: 'Ends Mar 31' },
  { title: 'Read 12 books', ends: 'Ends Dec 31' },
] as const

const TASKS_DONE_BEFORE = 6

export type PreviewState = {
  tasksDone: readonly string[]
  habitsDone: readonly string[]
  /** What the last press changed, for screen readers. */
  message: string
}

export type PreviewAction = { type: 'task-done'; id: string } | { type: 'habit'; id: string; done: boolean } | { type: 'start-again' }

export const PREVIEW_START: PreviewState = { tasksDone: [], habitsDone: ['read'], message: '' }

const openTasks = (tasksDone: readonly string[]) => PREVIEW_TASKS.filter((task) => !tasksDone.includes(task.id))

export function updatePreview(state: PreviewState, action: PreviewAction): PreviewState {
  if (action.type === 'start-again') return { ...PREVIEW_START, message: 'The sample day is back to the start.' }

  if (action.type === 'task-done') {
    const task = openTasks(state.tasksDone).find(({ id }) => id === action.id)
    if (!task) return state
    const tasksDone = [...state.tasksDone, task.id]
    const now = openTasks(tasksDone)[0]
    return { ...state, tasksDone, message: `${task.title}: done. ${now ? `Now: ${now.title}.` : 'Nothing waiting.'}` }
  }

  const habit = PREVIEW_HABITS.find(({ id }) => id === action.id)
  if (!habit || state.habitsDone.includes(habit.id) === action.done) return state
  return {
    ...state,
    habitsDone: action.done ? [...state.habitsDone, habit.id] : state.habitsDone.filter((id) => id !== habit.id),
    message: `${habit.name}: ${action.done ? 'completed' : 'check-in removed'}.`,
  }
}

export function previewView(state: PreviewState) {
  const [now, ...next] = openTasks(state.tasksDone)
  return {
    now: now as PreviewTask | undefined,
    next,
    habitsDone: state.habitsDone.length,
    tasksDoneThisWeek: TASKS_DONE_BEFORE + state.tasksDone.length,
    message: state.message,
  }
}
