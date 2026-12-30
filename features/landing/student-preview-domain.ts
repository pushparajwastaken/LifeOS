// The sample day on the students' landing page and what its buttons do. Nothing here is saved or sent. Pure TypeScript
// (node:test loads it).

export type SampleTask = { id: string; title: string; due?: string }

/** In the order Today shows them. */
export const SAMPLE_TASKS: readonly SampleTask[] = [
  { id: 'maths', title: 'Maths problem set', due: 'Due tomorrow' },
  { id: 'essay', title: 'Biology essay', due: 'Due Friday' },
  { id: 'chapter', title: 'Read chapter 4' },
]

/** The pretend clock ends here, for a page that is left open. */
const MAX_MINUTES = 120

export type StudentPreviewState = {
  done: readonly string[]
  /** The to-do being timed. */
  timer: { title: string; minutes: number } | null
  /** What the last stop saved. */
  saved: string | null
  /** What the last press changed, for screen readers. */
  message: string
}

/** `tick` is one pretend minute. */
export type StudentPreviewAction = { type: 'start'; id: string } | { type: 'done'; id: string } | { type: 'tick' } | { type: 'stop' } | { type: 'start-again' }

export const STUDENT_START: StudentPreviewState = { done: [], timer: null, saved: null, message: '' }

const openTasks = (done: readonly string[]) => SAMPLE_TASKS.filter((task) => !done.includes(task.id))

export function updateStudentPreview(state: StudentPreviewState, action: StudentPreviewAction): StudentPreviewState {
  const { timer } = state
  if (action.type === 'start-again') return { ...STUDENT_START, message: 'The sample day is back to the start.' }
  if (action.type === 'tick') return timer && timer.minutes < MAX_MINUTES ? { ...state, timer: { ...timer, minutes: timer.minutes + 1 } } : state
  if (action.type === 'stop') {
    if (!timer) return state
    const saved = `${timer.title}: ${Math.max(1, timer.minutes)} min saved.`
    return { ...state, timer: null, saved, message: saved }
  }

  const task = openTasks(state.done).find(({ id }) => id === action.id)
  if (!task) return state
  if (action.type === 'start') {
    if (timer) return { ...state, message: 'A timer is already running.' }
    return { ...state, timer: { title: task.title, minutes: 0 }, saved: null, message: `${task.title}: timer started.` }
  }
  const done = [...state.done, task.id]
  const [next] = openTasks(done)
  return { ...state, done, message: `${task.title}: done. ${next ? `Next: ${next.title}.` : 'All done for today.'}` }
}

export function studentView({ done, timer, saved, message }: StudentPreviewState) {
  const [first, ...then] = openTasks(done)
  return { first: first as SampleTask | undefined, then, timer, saved, message }
}
