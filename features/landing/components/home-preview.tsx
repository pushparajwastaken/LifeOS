'use client'

import { useReducer, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Check, TriangleAlert, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Figures } from '@/components/ui/figures'
import { StatLine } from '@/components/ui/stat-line'
import home from '@/features/dashboard/home.module.css'
import { formatDuration } from '@/features/learning/learning-domain'
import { PREVIEW_GOALS, PREVIEW_HABITS, PREVIEW_START, previewView, updatePreview, type PreviewAction, type PreviewTask } from '../preview-domain'
import styles from '../landing.module.css'

/** Home with a sample day. The buttons work, but only in this tab: nothing is saved or sent. */
export function HomePreview() {
  const [state, dispatch] = useReducer(updatePreview, PREVIEW_START)
  const { now, next, habitsDone, tasksDoneThisWeek, message } = previewView(state)
  const frame = useRef<HTMLDivElement>(null)

  /** The pressed control can disappear, so keyboard focus moves to `focusId`, the closest thing still there. */
  function press(action: PreviewAction, focusId: string) {
    flushSync(() => dispatch(action))
    frame.current?.querySelector<HTMLElement>(`#${focusId}`)?.focus()
  }

  return (
    <div className={styles.preview} ref={frame} role="group" aria-label="Home with a sample day">
      <header className={styles.previewHeader}>
        <h3>Good morning, Sam</h3>
        <StatLine parts={[`${tasksDoneThisWeek} tasks done this week`, '1 workout', '2 h 25 min learning']} />
      </header>

      <section className={home.now} aria-labelledby="preview-now-title">
        <h4 className={home.nowLabel} id="preview-now-title">{now?.inProgress ? 'Now, in progress' : 'Now'}</h4>
        <p className={home.nowTitle}>{now ? now.title : 'Nothing waiting'}</p>
        {now ? <TaskMeta task={now} className={home.nowMeta} /> : <p className={home.nowMeta}>That was the whole sample day.</p>}
        <div className={home.nowActions}>
          {/* One button for both states, so it keeps the focus when the last task is done. */}
          <Button size="lg" type="button" onClick={() => dispatch(now ? { type: 'task-done', id: now.id } : { type: 'start-again' })} aria-label={now ? `Mark done: ${now.title}` : undefined}>
            {now ? <><Check className="size-5" strokeWidth={3} aria-hidden="true" /> Mark done</> : 'Start again'}
          </Button>
        </div>
      </section>

      <div className={home.columns}>
        <section className={`${home.section} ${home.next}`} aria-labelledby="preview-next-title">
          <h4 className={styles.previewTitle} id="preview-next-title" tabIndex={-1}>Next</h4>
          {next.length ? (
            <ul className={home.list}>
              {next.map((task) => (
                <li className={home.row} key={task.id}>
                  <button className={home.check} type="button" onClick={() => press({ type: 'task-done', id: task.id }, 'preview-next-title')} aria-label={`Mark ${task.title} done`}>
                    <Check size={16} strokeWidth={3} aria-hidden="true" />
                  </button>
                  <div className={home.rowText}>
                    <span className={home.rowTitle}>{task.title}</span>
                    <TaskMeta task={task} className={home.meta} />
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className={home.empty}>Nothing else is queued.</p>}
        </section>

        <section className={`${home.section} ${home.habits}`} aria-labelledby="preview-habits-title">
          <div className={home.sectionHeader}>
            <h4 className={styles.previewTitle} id="preview-habits-title">Habits today</h4>
            <span className={home.meta}><Figures>{`${habitsDone} of ${PREVIEW_HABITS.length} done`}</Figures></span>
          </div>
          <ul className={home.list}>
            {PREVIEW_HABITS.map(({ id, name }) => {
              const complete = state.habitsDone.includes(id)
              return (
                <li className={`${home.row} ${home.habitRow}`} key={id}>
                  <div className={home.rowText}><span className={`${home.rowTitle}${complete ? ` ${home.rowTitleDone}` : ''}`}>{name}</span></div>
                  <div className={styles.habitActions}>
                    {complete ? (
                      <>
                        <span className={styles.completed}><Check size={16} aria-hidden="true" /> Completed</span>
                        <Button id={`preview-undo-${id}`} variant="ghost" className={styles.undo} type="button" onClick={() => press({ type: 'habit', id, done: false }, `preview-complete-${id}`)} aria-label={`Undo ${name}`}>
                          <Undo2 aria-hidden="true" /> Undo
                        </Button>
                      </>
                    ) : (
                      <Button id={`preview-complete-${id}`} variant="outline" type="button" onClick={() => press({ type: 'habit', id, done: true }, `preview-undo-${id}`)} aria-label={`Mark complete: ${name}`}>
                        <Check aria-hidden="true" /> Mark complete
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <section className={`${home.section} ${home.goals}`} aria-labelledby="preview-goals-title">
          <h4 className={styles.previewTitle} id="preview-goals-title">Goals</h4>
          <ul className={home.list}>
            {PREVIEW_GOALS.map((goal) => (
              <li className={home.row} key={goal.title}>
                <div className={home.rowText}>
                  <span className={home.rowTitle}>{goal.title}</span>
                  <span className={home.meta}><Figures>{goal.ends}</Figures></span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="sr-only" role="status">{message}</p>
    </div>
  )
}

function TaskMeta({ task, className }: { task: PreviewTask; className: string }) {
  const minutes = task.minutes ? formatDuration(task.minutes) : null
  return (
    <p className={className}>
      {task.overdue ? <span className={home.metaOverdue}><TriangleAlert size={15} strokeWidth={2.5} aria-hidden="true" />Overdue</span> : task.due}
      {minutes ? <> · <Figures>{minutes}</Figures></> : null}
    </p>
  )
}
