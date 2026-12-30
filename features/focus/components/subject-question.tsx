'use client'

import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { withTimeout } from '@/lib/with-timeout'
import type { SubjectQuestion as Question } from '../focus-control'
import { setSessionSubjectAction, type SessionSubjectInput } from '../session-subject-actions'
import { answerSubjectQuestion, taskOfTimer } from './focus-store'
import styles from './focus.module.css'

/** More subjects than this are reached by typing the name, which finds an existing one too. */
const SUBJECT_BUTTONS = 6
const ANSWER_WAIT_MS = 20_000
const NO_ANSWER = 'No answer from the server. You may be offline or signed out. Your time is safe; try again.'

/** The choices under "Which subject was that?". The session is saved already, so skipping loses nothing. */
export function SubjectQuestion({ question, timerId, onSkip }: { question: Question; timerId: string | null; onSkip: () => void }) {
  const id = useId()
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { guess, sessionId } = question
  const others = question.subjects.filter((subject) => subject.id !== guess?.id).slice(0, SUBJECT_BUTTONS)

  async function save(choice: Pick<SessionSubjectInput, 'subjectId' | 'newName'>) {
    if (saving) return
    setSaving(true)
    setProblem(null)
    const result = (await withTimeout(setSessionSubjectAction({ sessionId, ...choice, taskId: taskOfTimer(timerId) }), ANSWER_WAIT_MS).catch(() => undefined)) ?? { ok: false, text: NO_ANSWER }
    setSaving(false)
    if (result.ok) answerSubjectQuestion(sessionId, result.text)
    else setProblem(result.text)
  }

  function saveTyped(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const newName = String(new FormData(event.currentTarget).get('subject')).trim()
    if (newName) void save({ newName })
    else setProblem('Type a subject first, or choose Skip.')
  }

  return (
    <div className={styles.question}>
      <div className={styles.stepActions}>
        {guess ? <Button size="sm" aria-disabled={saving} onClick={() => void save(guess.id ? { subjectId: guess.id } : { newName: guess.name })}>{guess.name}</Button> : null}
        {others.map((subject) => <Button key={subject.id} variant="outline" size="sm" aria-disabled={saving} onClick={() => void save({ subjectId: subject.id })}>{subject.name}</Button>)}
        <form className={styles.stepActions} onSubmit={saveTyped}>
          <label htmlFor={`${id}-name`} className={styles.lengthLabel}>{guess || others.length ? 'Another subject' : 'Subject'}</label>
          <input id={`${id}-name`} name="subject" type="text" maxLength={120} autoComplete="off" className={`${styles.length} ${styles.subjectName}`} aria-describedby={problem ? `${id}-problem` : undefined} />
          <Button type="submit" variant="outline" size="sm" aria-disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </form>
        <Button variant="ghost" size="sm" onClick={onSkip}>Skip</Button>
      </div>
      {problem ? <p id={`${id}-problem`} className={styles.problem} role="alert">{problem}</p> : null}
    </div>
  )
}
