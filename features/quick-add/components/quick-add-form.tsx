'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react'
import { SESSION_LIMITS, SESSION_TYPES, SESSION_TYPE_LABELS, utcToZonedParts } from '@/features/learning/learning-domain'
import type { AddKind } from '@/features/search/search-domain'
import { formatDueDate, readTaskTitle, type QuickAddField, type QuickAddInput } from '../quick-add-domain'
import styles from './command-center.module.css'

export type Drafts = {
  /** `keptPhrase` is the date text the user chose to leave in the title. */
  task: { title: string; keptPhrase: string | null }
  note: { title: string; body: string }
  /** Null date and time mean "now", filled in once the time zone is known. */
  session: { topic: string; sessionType: string; durationMinutes: string; date: string | null; time: string | null }
  link: { url: string; title: string }
}
export const EMPTY_DRAFTS: Drafts = {
  task: { title: '', keptPhrase: null },
  note: { title: '', body: '' },
  session: { topic: '', sessionType: 'study', durationMinutes: '', date: null, time: null },
  link: { url: '', title: '' },
}

export type TimeZoneState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; timeZone: string }
export type FormProblem = { field: QuickAddField | null; message: string }
export type Added = { kind: AddKind; title: string; detail: string | null; href: string; existed: boolean }

const KINDS: Array<{ kind: AddKind; label: string; submit: string }> = [
  { kind: 'task', label: 'Task', submit: 'Add task' },
  { kind: 'note', label: 'Note', submit: 'Add note' },
  { kind: 'session', label: 'Learning', submit: 'Log session' },
  { kind: 'link', label: 'Link', submit: 'Save link' },
]
const ADDED: Record<AddKind, { done: string; link: string }> = {
  task: { done: 'Task added', link: 'See task' },
  note: { done: 'Note added', link: 'Open note' },
  session: { done: 'Session logged', link: 'Open learning log' },
  link: { done: 'Link saved', link: 'Open link details' },
}

type QuickAddFormProps = {
  kind: AddKind
  onKindChange: (kind: AddKind) => void
  drafts: Drafts
  onDraftChange: <K extends AddKind>(kind: K, change: Partial<Drafts[K]>) => void
  timeZone: TimeZoneState
  onRetryTimeZone: () => void
  /** When the form was opened; the default start of a learning session. */
  openedAt: Date
  saving: boolean
  problem: FormProblem | null
  onProblem: (problem: FormProblem) => void
  added: Added | null
  onSave: (input: QuickAddInput, detail: string | null) => void
  onLeave: () => void
}

export function QuickAddForm({
  kind, onKindChange, drafts, onDraftChange, timeZone, onRetryTimeZone, openedAt, saving, problem, onProblem, added, onSave, onLeave,
}: QuickAddFormProps) {
  const id = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const zone = timeZone.status === 'ready' ? timeZone.timeZone : null
  const today = zone ? utcToZonedParts(new Date().toISOString(), zone).date : null
  const start = zone ? utcToZonedParts(openedAt.toISOString(), zone) : { date: '', time: '' }
  const session = { ...drafts.session, date: drafts.session.date ?? start.date, time: drafts.session.time ?? start.time }
  const read = readTaskTitle(drafts.task.title, today)
  const useDate = read.due !== null && read.due.phrase !== drafts.task.keptPhrase

  // Start at the first field on opening and after each save. Changing the type leaves focus on the type buttons.
  const focusFirst = () => formRef.current?.querySelector<HTMLElement>('[data-first-field]')?.focus()
  useEffect(focusFirst, [])
  useEffect(() => {
    if (added) focusFirst()
  }, [added])
  useEffect(() => {
    if (problem?.field) formRef.current?.querySelector<HTMLElement>(`[name="${problem.field}"]`)?.focus()
  }, [problem])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    // The date checkbox goes away once the task is saved, and focus would be lost with it.
    if (document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'checkbox') focusFirst()
    if (kind === 'task') {
      if (timeZone.status === 'loading') return onProblem({ field: null, message: 'Still reading your time zone. Try again in a moment.' })
      const due = useDate && read.due && today ? { date: read.due.date, label: `Due ${formatDueDate(read.due.date, today)}` } : null
      onSave({ kind, title: due ? read.title : drafts.task.title.trim(), dueDate: due?.date ?? '' }, due?.label ?? null)
    } else if (kind === 'note') onSave({ kind, ...drafts.note }, null)
    else if (kind === 'session') onSave({ kind, ...session }, null)
    else onSave({ kind, ...drafts.link }, null)
  }

  const errorId = `${id}-error`
  const control = (name: QuickAddField) => ({
    id: `${id}-${name}`,
    name,
    className: styles.control,
    'aria-invalid': problem?.field === name || undefined,
    'aria-describedby': problem?.field === name ? errorId : undefined,
  })
  const field = (name: QuickAddField, label: string, input: ReactNode) => (
    <div className={styles.field}><label htmlFor={`${id}-${name}`}>{label}</label>{input}</div>
  )

  return (
    <form ref={formRef} className={styles.form} onSubmit={submit} noValidate aria-busy={saving}>
      <fieldset className={styles.kinds}>
        <legend className={styles.hidden}>What to add</legend>
        {KINDS.map((entry) => (
          <label key={entry.kind} className={styles.kind}>
            <input type="radio" name="kind" className={styles.hidden} checked={entry.kind === kind} onChange={() => onKindChange(entry.kind)} />
            <span>{entry.label}</span>
          </label>
        ))}
      </fieldset>

      <div role="status" className={added ? undefined : styles.hidden}>
        {added ? (
          <div className={styles.added}>
            <p>
              <strong>{added.existed ? 'You already saved this link. Nothing was added' : ADDED[added.kind].done}:</strong> {added.title}
              {added.detail ? <span className={styles.addedDetail}>{added.detail}</span> : null}
            </p>
            <Link href={added.href} onClick={onLeave}>{ADDED[added.kind].link}</Link>
          </div>
        ) : null}
      </div>

      {kind === 'task' ? (
        <>
          {field('title', 'Task', (
            <input {...control('title')} data-first-field type="text" autoComplete="off" enterKeyHint="done" placeholder="Call the bank tomorrow"
              value={drafts.task.title} onChange={(event) => onDraftChange('task', { title: event.target.value })} />
          ))}
          <div aria-live="polite">
            {timeZone.status === 'failed' ? (
              <p className={styles.hint}>
                Your time zone could not be read, so dates in the title will not be used. <button type="button" className={styles.textButton} onClick={() => { focusFirst(); onRetryTimeZone() }}>Try again</button>
              </p>
            ) : read.due && today ? (
              <label className={styles.due}>
                <input type="checkbox" checked={useDate} onChange={(event) => onDraftChange('task', { keptPhrase: event.target.checked ? null : read.due?.phrase ?? null })} />
                <span>
                  {useDate ? `Due ${formatDueDate(read.due.date, today)}` : 'No due date'}
                  <span className={styles.dueTitle}>Saved as “{useDate ? read.title : drafts.task.title.trim()}”</span>
                </span>
              </label>
            ) : <p className={styles.hint}>End with today, tomorrow, a weekday or a date like 2027-01-31 to set a due date.</p>}
          </div>
        </>
      ) : null}

      {kind === 'note' ? (
        <>
          {field('title', 'Title', <input {...control('title')} data-first-field type="text" autoComplete="off" value={drafts.note.title} onChange={(event) => onDraftChange('note', { title: event.target.value })} />)}
          {field('body', 'Note (optional)', <textarea {...control('body')} rows={5} value={drafts.note.body} onChange={(event) => onDraftChange('note', { body: event.target.value })} />)}
        </>
      ) : null}

      {kind === 'session' ? (
        <>
          {field('topic', 'Topic', <input {...control('topic')} data-first-field type="text" autoComplete="off" value={session.topic} onChange={(event) => onDraftChange('session', { topic: event.target.value })} />)}
          <div className={styles.pair}>
            {field('durationMinutes', 'Minutes', (
              <input {...control('durationMinutes')} type="number" inputMode="numeric" min={SESSION_LIMITS.minMinutes} max={SESSION_LIMITS.maxMinutes} step={1}
                value={session.durationMinutes} onChange={(event) => onDraftChange('session', { durationMinutes: event.target.value })} />
            ))}
            {field('sessionType', 'Type', (
              <select {...control('sessionType')} value={session.sessionType} onChange={(event) => onDraftChange('session', { sessionType: event.target.value })}>
                {SESSION_TYPES.map((type) => <option key={type} value={type}>{SESSION_TYPE_LABELS[type]}</option>)}
              </select>
            ))}
            {field('date', 'Date', <input {...control('date')} type="date" value={session.date} onChange={(event) => onDraftChange('session', { date: event.target.value })} />)}
            {field('time', 'Start time', <input {...control('time')} type="time" value={session.time} onChange={(event) => onDraftChange('session', { time: event.target.value })} />)}
          </div>
        </>
      ) : null}

      {kind === 'link' ? (
        <>
          {field('url', 'Link', <input {...control('url')} data-first-field type="url" inputMode="url" autoComplete="off" placeholder="https://" value={drafts.link.url} onChange={(event) => onDraftChange('link', { url: event.target.value })} />)}
          {field('title', 'Title (optional)', <input {...control('title')} type="text" autoComplete="off" value={drafts.link.title} onChange={(event) => onDraftChange('link', { title: event.target.value })} />)}
        </>
      ) : null}

      {problem ? <p id={errorId} className={styles.error} role="alert">{problem.message}</p> : null}
      <button type="submit" className={styles.submit} aria-disabled={saving}>{saving ? 'Saving…' : KINDS.find((entry) => entry.kind === kind)?.submit}</button>
    </form>
  )
}
