'use client'

import { useEffect, useReducer, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Check, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Figures } from '@/components/ui/figures'
import home from '@/features/dashboard/home.module.css'
import { STUDENT_START, studentView, updateStudentPreview, type StudentPreviewAction } from '../student-preview-domain'
import styles from '../landing.module.css'

const SECOND = 1000

/** Today with a sample day. The buttons work, but only in this tab: nothing is saved or sent. */
export function StudentPreview() {
  const [state, dispatch] = useReducer(updateStudentPreview, STUDENT_START)
  const { first, then, timer, saved, message } = studentView(state)
  const frame = useRef<HTMLDivElement>(null)
  const running = timer !== null

  useEffect(() => {
    if (!running) return
    const clock = setInterval(() => dispatch({ type: 'tick' }), SECOND)
    return () => clearInterval(clock)
  }, [running])

  /** The pressed control disappears, so keyboard focus moves to `focusId`, the closest thing still there. */
  function press(action: StudentPreviewAction, focusId: string) {
    flushSync(() => dispatch(action))
    frame.current?.querySelector<HTMLElement>(`#${focusId}`)?.focus()
  }

  return (
    <div className={styles.preview} ref={frame} role="group" aria-label="Today with a sample day">
      <header className={styles.previewHeader}>
        <h3>Today</h3>
        <p className={styles.previewExam}><Figures>Maths final in 12 days</Figures></p>
      </header>

      {timer || saved ? (
        <div className={styles.clock}>
          <p id="preview-clock" tabIndex={-1}>{timer ? <><strong>{timer.title}</strong> <Figures>{`${timer.minutes} min`}</Figures></> : <Figures>{saved ?? ''}</Figures>}</p>
          {timer ? <Button variant="outline" type="button" onClick={() => press({ type: 'stop' }, 'preview-clock')}><Square size={14} fill="currentColor" aria-hidden="true" /> Stop</Button> : null}
          {timer ? <p className={styles.clockNote}>In this sample, a second counts as a minute.</p> : null}
        </div>
      ) : null}

      <section className={home.now} aria-labelledby="preview-first-title">
        <h4 className={home.nowLabel} id="preview-first-title">{first ? 'Do this first' : 'To do'}</h4>
        <p className={home.nowTitle}>{first ? first.title : 'All done for today.'}</p>
        {first?.due ? <p className={home.nowMeta}>{first.due}</p> : null}
        <div className={home.nowActions}>
          {first ? <Button size="lg" type="button" onClick={() => dispatch({ type: 'start', id: first.id })} aria-label={`Start ${first.title}`}><Play size={16} aria-hidden="true" /> Start</Button> : null}
          {/* One button for both states, so it keeps the focus when the last to-do is done. */}
          <Button key="done" size="lg" variant="outline" type="button" onClick={() => dispatch(first ? { type: 'done', id: first.id } : { type: 'start-again' })} aria-label={first ? `Mark done: ${first.title}` : undefined}>
            {first ? <><Check className="size-5" strokeWidth={3} aria-hidden="true" /> Mark done</> : 'Start again'}
          </Button>
        </div>
      </section>

      <section className={home.section} aria-labelledby="preview-then-title">
        <h4 className={styles.previewTitle} id="preview-then-title" tabIndex={-1}>Then</h4>
        {then.length ? (
          <ul className={home.list}>
            {then.map((task) => (
              <li className={home.row} key={task.id}>
                <button className={home.check} type="button" onClick={() => press({ type: 'done', id: task.id }, 'preview-then-title')} aria-label={`Mark ${task.title} done`}>
                  <Check size={16} strokeWidth={3} aria-hidden="true" />
                </button>
                <div className={home.rowText}>
                  <span className={home.rowTitle}>{task.title}</span>
                  {task.due ? <p className={home.meta}>{task.due}</p> : null}
                </div>
                <Button size="sm" variant="outline" type="button" onClick={() => dispatch({ type: 'start', id: task.id })} aria-label={`Start ${task.title}`}><Play size={16} aria-hidden="true" /> Start</Button>
              </li>
            ))}
          </ul>
        ) : <p className={home.empty}>Nothing else for today.</p>}
      </section>
      <p className="sr-only" role="status">{message}</p>
    </div>
  )
}
