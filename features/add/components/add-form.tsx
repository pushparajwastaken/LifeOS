'use client'

import Link from 'next/link'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { getLocalDateKey } from '@/features/habits/habit-domain'
import styles from '@/features/quick-add/components/command-center.module.css'
import { NO_ANSWER, NO_TIME_ZONE } from '@/features/quick-add/quick-add-domain'
import { withTimeout } from '@/lib/with-timeout'
import type { AddContext, AddItemResult } from '../add-actions'
import { ADD_KINDS, ADD_KIND_LABELS, EMPTY_TITLE, EXAM_NEEDS_DATE, describeAdd, readAdd, type AddItem, type AddItemKind } from '../add-domain'
import s from './add-dialog.module.css'

export type AddActions = { readContext: () => Promise<AddContext | null>; add: (item: AddItem) => Promise<AddItemResult> }
type Added = { kind: AddItemKind; title: string; detail: string; href: string }

const READ_WAIT_MS = 12_000
const SAVE_WAIT_MS = 20_000

const localToday = (context: AddContext | null) => (context ? getLocalDateKey(new Date(), context.timeZone) : null)

type AddFormProps = {
  actions: AddActions
  inputRef: RefObject<HTMLInputElement | null>
  /** What to start with. `kind` counts as chosen by hand. */
  typed?: string
  kind?: AddItemKind | null
  /** The id of the text that asks the question, when it is already on the page. */
  labelledBy?: string
  onSaving?: (saving: boolean) => void
  onAdded?: () => void
  onOpenAdded?: () => void
}

/** One box for adding anything: the guess is shown under it and can be changed before saving. */
export function AddForm({ actions, inputRef, typed = '', kind: startKind = null, labelledBy, onSaving, onAdded, onOpenAdded }: AddFormProps) {
  const id = useId()
  const [text, setText] = useState(typed)
  const [chosen, setChosen] = useState<AddItemKind | null>(startKind)
  const [context, setContext] = useState<AddContext | null>(null)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [added, setAdded] = useState<Added | null>(null)
  const reading = useRef<Promise<AddContext | null> | null>(null)

  function readContext() {
    const request = withTimeout(actions.readContext(), READ_WAIT_MS).catch(() => null)
    reading.current = request
    void request.then((value) => { if (value && reading.current === request) setContext(value) })
    return request
  }
  const onStart = useEffectEvent(() => { void readContext() })
  useEffect(() => onStart(), [])

  const subjects = context?.subjects ?? []
  const today = localToday(context)
  const guess = readAdd(text, today, subjects, chosen)

  function changeSaving(next: boolean) {
    setSaving(next)
    onSaving?.(next)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setAdded(null)
    if (!text.trim()) {
      setProblem(EMPTY_TITLE)
      inputRef.current?.focus()
      return
    }
    setProblem(null)
    changeSaving(true)
    // Fast typists press Add before the time zone is known; a date read without it could be the wrong day.
    const known = context ?? await reading.current ?? await readContext()
    if (!known) {
      changeSaving(false)
      return setProblem(NO_TIME_ZONE)
    }
    const item = readAdd(text, localToday(known), known.subjects, chosen)
    if (item.kind === 'exam' && !item.date) {
      changeSaving(false)
      setProblem(EXAM_NEEDS_DATE)
      inputRef.current?.focus()
      return
    }
    // With an expired session the proxy redirects the call to the sign-in page, so it can fail or come back empty.
    const result = (await withTimeout(actions.add(item), SAVE_WAIT_MS).catch(() => undefined)) ?? { ok: false as const, message: NO_ANSWER }
    changeSaving(false)
    if (!result.ok) return setProblem(result.message)
    setAdded({ kind: result.kind, title: result.title, detail: describeAdd(item, localToday(known), known.subjects), href: result.href })
    setText('')
    setChosen(null)
    inputRef.current?.focus()
    onAdded?.()
  }

  return (
    <form className={styles.form} onSubmit={(event) => void save(event)} noValidate aria-busy={saving}>
      <div className={styles.field}>
        {labelledBy ? null : <label htmlFor={`${id}-text`}>What do you need to add?</label>}
        <input
          ref={inputRef} id={`${id}-text`} className={styles.control} type="text" autoComplete="off" enterKeyHint="done"
          placeholder={guess.kind === 'habit' ? 'Read 10 pages' : 'Biology essay friday'} aria-labelledby={labelledBy}
          value={text} readOnly={saving} aria-invalid={problem !== null || undefined} aria-describedby={problem ? `${id}-problem` : `${id}-guess`}
          onChange={(event) => { setText(event.target.value); setProblem(null) }}
        />
      </div>

      <div className={s.kinds} role="group" aria-label="Add it as">
        {ADD_KINDS.map((kind) => (
          <button key={kind} type="button" className={s.kind} aria-pressed={guess.kind === kind} onClick={() => { if (!saving) { setChosen(kind); setProblem(null) } }}>{ADD_KIND_LABELS[kind]}</button>
        ))}
      </div>
      <p id={`${id}-guess`} className={s.guess} role="status">{text.trim() || guess.kind === 'habit' ? describeAdd(guess, today, subjects) : 'You can end with a day, like “friday” or “12 january”.'}</p>

      {problem ? <p id={`${id}-problem`} className={styles.error} role="alert">{problem}</p> : null}
      <button type="submit" className={styles.submit} aria-disabled={saving}>{saving ? 'Adding…' : 'Add'}</button>

      <div role="status" className={added ? undefined : styles.hidden}>
        {added ? (
          <div className={styles.added}>
            <p>
              <strong>{ADD_KIND_LABELS[added.kind]} added:</strong> {added.title}
              {added.detail ? <span className={styles.addedDetail}>{added.detail}</span> : null}
            </p>
            <Link href={added.href} onClick={onOpenAdded}>Open</Link>
          </div>
        ) : null}
      </div>
    </form>
  )
}
