'use client'

import { useEffect, useRef, useState } from 'react'
import styles from '@/components/layout/page.module.css'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { PLANNER_LIMITS, addDays, isDateKey } from '../planner-domain'
import { BLOCK_LIMITS, BLOCK_WEEKDAYS, nextOccurrence, repeatSummary, type PlanBlock } from '../timeline-domain'
import timeline from '../timeline.module.css'

type Option = { id: string; name: string }
type BlockFormProps = {
  action: (formData: FormData) => Promise<void>
  /** The day being viewed, and the start for a new block. */
  date: string
  time: string
  today: string
  subjects: Option[]
  tasks: Option[]
  block?: PlanBlock
}

/** A heading that takes the focus when it appears, so the keyboard and screen readers continue in the form it opens. */
export function FocusHeading({ id, children }: { id: string; children: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return <h2 id={id} ref={heading} tabIndex={-1}>{children}</h2>
}

/** Add or edit a planned block. */
export function BlockForm({ action, date, time, today, subjects, tasks, block }: BlockFormProps) {
  const prefix = block ? 'edit-block' : 'new-block'
  const initial = { date: block?.date ?? date, days: block?.repeatDays ?? [] }
  // Mirrors two fields, for the summary and the earliest last day. The form itself is not controlled.
  const [chosen, setChosen] = useState(initial)
  const repeats = chosen.days.length > 0
  const firstDay = isDateKey(chosen.date) && repeats ? nextOccurrence({ date: chosen.date, repeatDays: chosen.days, repeatUntil: null, skippedDates: [] }, chosen.date) : null

  return (
    <form action={action} className={styles.editorForm} onReset={() => setChosen(initial)}>
      <input type="hidden" name="viewDate" value={date} />
      {block ? <input type="hidden" name="blockId" value={block.id} /> : null}
      <div className={styles.fieldGrid}>
        <Field className={styles.fieldWide}>
          <FieldLabel htmlFor={`${prefix}-title`}>Title</FieldLabel>
          <Input id={`${prefix}-title`} name="title" required maxLength={BLOCK_LIMITS.title} defaultValue={block?.title ?? ''} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${prefix}-time`}>Start time</FieldLabel>
          <Input id={`${prefix}-time`} name="time" type="time" required defaultValue={block?.time ?? time} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${prefix}-minutes`}>Length (minutes)</FieldLabel>
          <Input id={`${prefix}-minutes`} name="minutes" type="number" inputMode="numeric" required min={BLOCK_LIMITS.minMinutes} max={BLOCK_LIMITS.maxMinutes} step={1} defaultValue={block?.minutes ?? 60} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${prefix}-subject`}>Subject (optional)</FieldLabel>
          <select id={`${prefix}-subject`} name="subjectId" className={styles.nativeSelect} defaultValue={block?.subjectId ?? ''}>
            <option value="">No subject</option>
            {block?.subjectId && !subjects.some((subject) => subject.id === block.subjectId) ? <option value={block.subjectId}>Current subject (keep)</option> : null}
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${prefix}-task`}>Task (optional)</FieldLabel>
          <select id={`${prefix}-task`} name="taskId" className={styles.nativeSelect} defaultValue={block?.taskId ?? ''}>
            <option value="">No task</option>
            {block?.taskId && !tasks.some((task) => task.id === block.taskId) ? <option value={block.taskId}>Current task (keep)</option> : null}
            {tasks.map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}
          </select>
        </Field>
        <fieldset className={`${styles.fieldWide} ${timeline.weekdays}`}>
          <legend>Repeat on (optional)</legend>
          {BLOCK_WEEKDAYS.map(({ value, label }) => (
            <label key={value} className={styles.checkLabel}>
              <input
                type="checkbox" name="repeatDays" value={value} defaultChecked={initial.days.includes(value)}
                onChange={(event) => {
                  const { checked } = event.target
                  setChosen((current) => ({ ...current, days: checked ? [...current.days, value].sort((a, b) => a - b) : current.days.filter((day) => day !== value) }))
                }}
              /> {label}
            </label>
          ))}
        </fieldset>
        <Field>
          <FieldLabel htmlFor={`${prefix}-date`}>{repeats ? 'Series starts on' : 'Date'}</FieldLabel>
          <Input
            id={`${prefix}-date`} name="date" type="date" required defaultValue={initial.date}
            min={repeats ? undefined : addDays(today, -PLANNER_LIMITS.rangeDays)} max={addDays(today, PLANNER_LIMITS.rangeDays)}
            onChange={(event) => {
              const { value } = event.target
              setChosen((current) => ({ ...current, date: value }))
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${prefix}-until`}>Repeat until (optional)</FieldLabel>
          <Input id={`${prefix}-until`} name="repeatUntil" type="date" defaultValue={block?.repeatUntil ?? ''} min={firstDay ?? undefined} aria-describedby={`${prefix}-until-hint`} />
          <FieldDescription id={`${prefix}-until-hint`}>The last day it can happen. Used only when a weekday is chosen.</FieldDescription>
        </Field>
      </div>
      <div className={styles.editorFooter}>
        <p>
          {block?.repeatDays
            ? 'Saving changes every day of this series, past and future.'
            : repeats ? `${repeatSummary(chosen.days, null)}.` : 'This block happens once.'}
        </p>
        <SubmitButton pendingLabel="Saving…">{block ? (block.repeatDays ? 'Save whole series' : 'Save block') : 'Add block'}</SubmitButton>
      </div>
    </form>
  )
}
