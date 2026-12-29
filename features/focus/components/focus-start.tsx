'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AddPanel } from '@/components/ui/add-panel'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import pageStyles from '@/components/layout/page.module.css'
import { SESSION_TYPES, SESSION_TYPE_LABELS } from '@/features/learning/learning-domain'
import type { QuestOption, SubjectOption } from '@/features/learning/learning-service'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { startFocusAction } from '../focus-actions'
import { FOCUS_DEFAULTS, FOCUS_KINDS, FOCUS_KIND_LABELS, FOCUS_LIMITS, FOCUS_MODES, FOCUS_MODE_LABELS, timerLabel, type FocusKind, type FocusMode } from '../focus-domain'
import type { FocusStartData } from '../focus-service'
import { takeFocusReading, useFocus } from './focus-store'
import styles from './focus.module.css'

type FocusStartProps = { data: FocusStartData; subjects: SubjectOption[]; quests: QuestOption[]; open: boolean }

/** The start form on the learning log, or what is being timed. */
export function FocusStart({ data, subjects, quests, open }: FocusStartProps) {
  const { snapshot } = data
  const { state, epoch } = useFocus()

  // The bar in the shell learns about the timer from this page, for example right after starting one.
  useEffect(() => {
    if (snapshot) takeFocusReading(epoch, snapshot)
  }, [epoch, snapshot])

  const timer = snapshot && snapshot.at > state.at ? snapshot.timer : state.timer
  return (
    <section className={pageStyles.panel} aria-labelledby="focus-title">
      {timer ? (
        <>
          <div className={pageStyles.sectionHeader}><h2 id="focus-title">Focus timer</h2></div>
          <p className={styles.running}>{timerLabel(timer)}. Pause or stop it in the bar at the top of any page.</p>
        </>
      ) : (
        <AddPanel label="Start focus timer" summaryId="focus-title" primary open={open}>
          <StartForm data={data} subjects={subjects} quests={quests} />
        </AddPanel>
      )}
    </section>
  )
}

function Choices<T extends string>({ legend, name, options, labels, value, onChange }: { legend: string; name: string; options: readonly T[]; labels: Record<T, string>; value: T; onChange: (value: T) => void }) {
  return (
    <fieldset className={styles.choices}>
      <legend>{legend}</legend>
      <div className={styles.choiceRow}>
        {options.map((option) => (
          <label key={option} className={styles.choice}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />
            <span>{labels[option]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function StartForm({ data, subjects, quests }: Omit<FocusStartProps, 'open'>) {
  const [kind, setKind] = useState<FocusKind>('study')
  const [mode, setMode] = useState<FocusMode>('stopwatch')
  const [problem, setProblem] = useState(false)
  const topic = useRef<HTMLInputElement>(null)

  /** Checked here as well, because the answer from the server would empty the form. */
  function check(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget)
    const missing = kind === 'study' && !['subjectId', 'questId', 'topic'].some((name) => String(form.get(name) ?? '').trim())
    setProblem(missing)
    if (!missing) return
    event.preventDefault()
    topic.current?.focus()
  }

  const noProjects = kind === 'work' && data.projects.length === 0
  return (
    <form action={startFocusAction} onSubmit={check} className={pageStyles.editorForm}>
      <div className={pageStyles.fieldGrid}>
        <Choices legend="What for" name="kind" options={FOCUS_KINDS} labels={FOCUS_KIND_LABELS} value={kind} onChange={(next) => { setKind(next); setProblem(false) }} />
        <Choices legend="How to time it" name="mode" options={FOCUS_MODES} labels={FOCUS_MODE_LABELS} value={mode} onChange={setMode} />

        {kind === 'study' && subjects.length > 0 ? (
          <Field>
            <FieldLabel htmlFor="focus-subject">Subject</FieldLabel>
            <select id="focus-subject" name="subjectId" className={pageStyles.nativeSelect} defaultValue="">
              <option value="">No subject</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </Field>
        ) : null}
        {kind === 'study' && quests.length > 0 ? (
          <Field>
            <FieldLabel htmlFor="focus-quest">Side quest</FieldLabel>
            <select id="focus-quest" name="questId" className={pageStyles.nativeSelect} defaultValue="">
              <option value="">No quest</option>
              {quests.map((quest) => <option key={quest.id} value={quest.id}>{quest.title}</option>)}
            </select>
          </Field>
        ) : null}
        {kind === 'work' && !noProjects ? (
          <Field>
            <FieldLabel htmlFor="focus-project">Project</FieldLabel>
            <select id="focus-project" name="projectId" className={pageStyles.nativeSelect} defaultValue="" required>
              <option value="">Choose a project</option>
              {data.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </Field>
        ) : null}
        {noProjects ? (
          <p className={`${pageStyles.mutedNote} ${pageStyles.fieldWide}`}>
            {data.projectsFailed ? 'Your projects could not be loaded. Refresh to try again.' : <>Work time belongs to a project. <Link href="/professional" className={pageStyles.subtleLink}>Add a project</Link> first.</>}
          </p>
        ) : (
          <Field>
            <FieldLabel htmlFor="focus-topic">Topic</FieldLabel>
            <Input
              ref={topic} id="focus-topic" name="topic" maxLength={FOCUS_LIMITS.topic} placeholder="What will you work on?"
              aria-invalid={problem || undefined} aria-describedby={problem ? 'focus-problem' : undefined}
            />
            {problem ? <p id="focus-problem" className={styles.problem}>Choose a subject or quest, or enter a topic.</p> : null}
          </Field>
        )}
        {kind === 'study' ? (
          <Field>
            <FieldLabel htmlFor="focus-type">Type</FieldLabel>
            <select id="focus-type" name="sessionType" className={pageStyles.nativeSelect} defaultValue="study">
              {SESSION_TYPES.map((type) => <option key={type} value={type}>{SESSION_TYPE_LABELS[type]}</option>)}
            </select>
          </Field>
        ) : null}
        {mode === 'pomodoro' ? (
          <>
            <Field>
              <FieldLabel htmlFor="focus-minutes">Focus (minutes)</FieldLabel>
              <Input id="focus-minutes" name="focusMinutes" type="number" inputMode="numeric" required min={FOCUS_LIMITS.minFocus} max={FOCUS_LIMITS.maxFocus} step={1} defaultValue={FOCUS_DEFAULTS.focus} />
            </Field>
            <Field>
              <FieldLabel htmlFor="focus-break">Break (minutes)</FieldLabel>
              <Input id="focus-break" name="breakMinutes" type="number" inputMode="numeric" required min={FOCUS_LIMITS.minBreak} max={FOCUS_LIMITS.maxBreak} step={1} defaultValue={FOCUS_DEFAULTS.break} />
              <FieldDescription>Breaks are not counted as focus.</FieldDescription>
            </Field>
          </>
        ) : null}
        <Field>
          <FieldLabel htmlFor="focus-earlier">I started earlier (minutes ago)</FieldLabel>
          <Input id="focus-earlier" name="earlierMinutes" type="number" inputMode="numeric" min={0} max={FOCUS_LIMITS.maxEarlier} step={1} placeholder="0" aria-describedby="focus-earlier-hint" />
          <FieldDescription id="focus-earlier-hint">Saved in your log, but never counted in rankings.</FieldDescription>
        </Field>
      </div>
      {noProjects ? null : <div className={pageStyles.editorFooter}><SubmitButton pendingLabel="Starting…">Start timer</SubmitButton></div>}
    </form>
  )
}
