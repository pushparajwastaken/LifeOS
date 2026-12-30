'use client'

import Link from 'next/link'
import { Maximize2, Pause, Play, Square, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { formatDuration } from '@/features/learning/learning-domain'
import { discardFocusAction, finishFocusAction, setFocusRunningAction } from '../focus-actions'
import type { FocusAction, FocusStep } from '../focus-control'
import { elapsedSeconds, focusSeconds, formatClock, phaseAt, timerLabel, type FocusTimer } from '../focus-domain'
import { dismissFocusStep, refreshFocus, runFocusAction, useFocus, useSeconds } from './focus-store'
import { FocusScreen } from './focus-screen'
import styles from './focus.module.css'
import { SubjectQuestion } from './subject-question'

const PAGE_READING_AGE_MS = 60_000
const RETURN_READING_AGE_MS = 10_000

const LOGS = { study: { href: '/learning', label: 'Open learning log' }, work: { href: '/professional', label: 'Open project time' } }

const stop = (timer: FocusTimer, minutes: number | null = null) => runFocusAction('finish', () => finishFocusAction({ timerId: timer.id, minutes }), minutes)
const discard = (timer: FocusTimer) => runFocusAction('discard', () => discardFocusAction({ timerId: timer.id }))

/**
 * The running timer, on every signed-in page. It loads after the page and shows nothing until there is a timer.
 * `userEmail` is missing on loading and error screens: they keep showing what is already known.
 */
export function FocusBar({ userEmail }: { userEmail?: string }) {
  const { state, epoch } = useFocus()
  const { timer, busy, step, clockOffset } = state
  const signedIn = Boolean(userEmail)
  const stopButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!signedIn) return
    // After the page's own effects, so a page that already read the timer saves this request.
    const first = setTimeout(() => void refreshFocus(epoch, PAGE_READING_AGE_MS), 0)
    // The timer may have been paused or stopped on another device in the meantime.
    const again = () => { if (document.visibilityState === 'visible') void refreshFocus(epoch, RETURN_READING_AGE_MS) }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('online', again)
    return () => {
      clearTimeout(first)
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('online', again)
    }
  }, [signedIn, epoch])

  // The keyboard moves to a new message or question, because the button that led to it may be gone. One that was
  // already open when this page appeared does not take the focus again.
  const stepBox = useRef<HTMLDivElement>(null)
  const shownStep = useRef(step)
  useEffect(() => {
    if (step && step !== shownStep.current) stepBox.current?.focus({ preventScroll: true })
    shownStep.current = step
  }, [step])

  // The start button in the top bar goes away once the timer runs, which would leave the keyboard nowhere. Not to the
  // Stop button: a second press of the same key must not stop what the first one started.
  const bar = useRef<HTMLElement>(null)
  const wasBusy = useRef(busy)
  useEffect(() => {
    if (wasBusy.current === 'start' && timer && document.activeElement === document.body) bar.current?.focus({ preventScroll: true })
    wasBusy.current = busy
  }, [busy, timer])

  // Kept as the timer's id, so the view closes when that timer ends and the next one starts in the bar.
  const [fullScreenId, setFullScreenId] = useState<string | null>(null)
  const fullScreenButton = useRef<HTMLButtonElement>(null)
  const leaveFullScreen = useCallback(() => setFullScreenId(null), [])
  const fullScreen = timer !== null && timer.id === fullScreenId

  if (!timer && !step) return null

  function close() {
    dismissFocusStep()
    // The button that was pressed is about to disappear.
    ;(stopButton.current ?? document.getElementById('main-content'))?.focus({ preventScroll: true })
  }

  // One place at a time: a question that comes up in full screen is answered there, unless the timer has ended.
  const stepRow = step ? <Step box={stepBox} step={step} timer={timer} busy={busy !== null} onClose={close} /> : null

  return (
    <section ref={bar} className={styles.bar} aria-label="Focus timer" tabIndex={-1}>
      {timer ? (
        <div className={styles.row}>
          <TimerFace timer={timer} clockOffset={clockOffset} />
          <div className={styles.controls}>
            <button ref={fullScreenButton} type="button" className={styles.control} onClick={() => setFullScreenId(timer.id)}>
              <Maximize2 size={18} aria-hidden="true" />
              <span className={styles.controlText}>Full screen</span>
            </button>
            <TimerButtons timer={timer} busy={busy} stopRef={fullScreen ? undefined : stopButton} />
          </div>
        </div>
      ) : null}
      {fullScreen ? null : stepRow}
      <FocusScreen open={fullScreen} onClose={leaveFullScreen} returnTo={() => stepBox.current ?? fullScreenButton.current ?? document.getElementById('main-content')}>
        {fullScreen ? (
          <>
            <TimerFace timer={timer} clockOffset={clockOffset} />
            <div className={styles.controls}><TimerButtons timer={timer} busy={busy} stopRef={stopButton} /></div>
            {stepRow}
          </>
        ) : null}
      </FocusScreen>
    </section>
  )
}

function TimerButtons({ timer, busy, stopRef }: { timer: FocusTimer; busy: FocusAction | null; stopRef?: RefObject<HTMLButtonElement | null> }) {
  return (
    <>
      <button
        type="button" className={styles.control} aria-disabled={busy !== null}
        onClick={() => void runFocusAction('running', () => setFocusRunningAction({ timerId: timer.id, running: !timer.runningSince }))}
      >
        {timer.runningSince ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        <span className={styles.controlText}>{timer.runningSince ? 'Pause' : 'Continue'}</span>
      </button>
      <button ref={stopRef} type="button" className={styles.control} data-main="" aria-disabled={busy !== null} onClick={() => void stop(timer)}>
        <Square size={16} fill="currentColor" aria-hidden="true" />
        <span className={styles.controlText}>{busy === 'finish' ? 'Saving…' : 'Stop'}</span>
      </button>
    </>
  )
}

function TimerFace({ timer, clockOffset }: { timer: FocusTimer; clockOffset: number }) {
  const elapsed = elapsedSeconds(timer, useSeconds(timer.runningSince !== null) + clockOffset)
  const phase = phaseAt(timer, elapsed)
  const doing = phase ? `${phase.phase === 'focus' ? 'Focus' : 'Break'}, round ${phase.round}` : 'Running'
  const focused = focusSeconds(timer.mode, timer.focusMinutes, timer.breakMinutes, elapsed)
  return (
    <>
      <span role="timer" className={styles.clock} aria-label={phase ? 'Time left in this phase' : 'Elapsed time'}>{formatClock(phase ? phase.secondsLeft : elapsed)}</span>
      <div className={styles.about}>
        <p className={styles.label}>{timerLabel(timer)}</p>
        <p className={styles.meta}>
          {/* Announced when it changes: a break starts or ends, or the timer is paused. */}
          <span role="status">{timer.runningSince ? doing : 'Paused'}</span>
          {phase ? <span> · {formatClock(focused)} focused</span> : null}
        </p>
      </div>
    </>
  )
}

type StepProps = { step: FocusStep; timer: FocusTimer | null; busy: boolean; onClose: () => void }

function stepText(step: FocusStep): string {
  if (step.type === 'subject') return `${step.minutes ? formatDuration(step.minutes) : 'Time'} saved. Which subject was that?`
  return step.type === 'message' && step.saved?.minutes ? `${step.text} ${formatDuration(step.saved.minutes)}.` : step.text
}

function Step({ box, ...props }: StepProps & { box: RefObject<HTMLDivElement | null> }) {
  const { step } = props
  const textId = useId()
  return (
    <div ref={box} className={styles.step} role="group" aria-labelledby={textId} tabIndex={-1}>
      <p id={textId} className={styles.stepText} data-tone={step.type === 'retry' || (step.type === 'message' && step.tone === 'error') ? 'error' : undefined}>
        {stepText(step)}
      </p>
      <StepActions {...props} />
    </div>
  )
}

function StepActions({ step, timer, busy, onClose }: StepProps) {
  if (step.type === 'subject') return <SubjectQuestion key={step.question.sessionId} question={step.question} timerId={step.timerId} onSkip={onClose} />
  if (step.type === 'message' || !timer) {
    const log = step.type === 'message' && step.saved ? LOGS[step.saved.kind] : null
    return (
      <div className={styles.stepActions}>
        {log ? <Link className={styles.link} href={log.href} onClick={dismissFocusStep}>{log.label}</Link> : null}
        <button type="button" className={styles.close} aria-label="Close message" onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </div>
    )
  }
  if (step.type === 'confirm-length') return <LengthForm timer={timer} max={step.max} busy={busy} onClose={onClose} />
  if (step.type === 'too-short') {
    return (
      <div className={styles.stepActions}>
        <StepButton busy={busy} onClick={() => void discard(timer)}>Discard</StepButton>
        <StepButton onClick={onClose}>Keep going</StepButton>
      </div>
    )
  }
  return (
    <div className={styles.stepActions}>
      <StepButton busy={busy} onClick={() => void stop(timer, step.minutes)}>Try again</StepButton>
      <StepButton onClick={onClose}>Not now</StepButton>
    </div>
  )
}

/** Stays focusable while it waits, so the keyboard keeps its place. */
function StepButton({ busy = false, onClick, children }: { busy?: boolean; onClick: () => void; children: ReactNode }) {
  return <Button variant="outline" size="sm" aria-disabled={busy} onClick={busy ? undefined : onClick}>{children}</Button>
}

function LengthForm({ timer, max, busy, onClose }: { timer: FocusTimer; max: number; busy: boolean; onClose: () => void }) {
  const inputId = useId()

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const minutes = Number(new FormData(event.currentTarget).get('minutes'))
    if (!busy && Number.isInteger(minutes) && minutes > 0) void stop(timer, minutes)
  }

  return (
    <form className={styles.stepActions} onSubmit={save}>
      <label htmlFor={inputId} className={styles.lengthLabel}>Minutes, up to {max}</label>
      <input id={inputId} name="minutes" type="number" inputMode="numeric" required min={1} max={max} step={1} className={styles.length} />
      <Button type="submit" size="sm" aria-disabled={busy}>Save</Button>
      <StepButton busy={busy} onClick={() => void discard(timer)}>Discard timer</StepButton>
      <StepButton onClick={onClose}>Keep going</StepButton>
    </form>
  )
}
