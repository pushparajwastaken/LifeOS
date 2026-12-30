// What the running-timer bar knows, and how each answer from the server changes it. Pure TypeScript (node:test loads it).
import type { FocusKind, FocusTimer } from './focus-domain.ts'

/** A reading of the timer, with the server time (ms) just before it was read. */
export type FocusSnapshot = { timer: FocusTimer | null; at: number }

/** "Which subject was that?" for a saved session without one. A `guess` without an id is a subject the user doesn't have yet. */
export type SubjectQuestion = {
  sessionId: string
  subjects: Array<{ id: string; name: string }>
  guess: { id: string | null; name: string } | null
}

export type FocusReply = {
  /** `failed`: nothing changed. `unknown`: the database did not answer, so it may have changed. */
  status: 'started' | 'already_running' | 'updated' | 'saved' | 'discarded' | 'missing' | 'too_short' | 'confirm_length' | 'failed' | 'unknown'
  text: string
  minutes: number | null
  /** The timer after the action, or null when it was not read. */
  snapshot: FocusSnapshot | null
  question?: SubjectQuestion | null
}

export type FocusAction = 'start' | 'running' | 'finish' | 'discard'

export type FocusStep =
  | { type: 'message'; tone: 'info' | 'error'; text: string; saved?: { kind: FocusKind; minutes: number | null } }
  /** The session is already saved; `timerId` is the timer it came from. */
  | { type: 'subject'; minutes: number | null; timerId: string | null; question: SubjectQuestion }
  | { type: 'too-short'; text: string }
  | { type: 'confirm-length'; text: string; max: number }
  /** `unsure`: an earlier stop got no answer, so it may have been saved. */
  | { type: 'retry'; text: string; minutes: number | null; unsure: boolean }

export type FocusState = {
  timer: FocusTimer | null
  /** Server time of the newest reading. */
  at: number
  /** Add to this device's clock to get the server's. */
  clockOffset: number
  busy: FocusAction | null
  step: FocusStep | null
}

export const NO_FOCUS: FocusState = { timer: null, at: 0, clockOffset: 0, busy: null, step: null }

const NO_ANSWER = 'No answer from the server. You may be offline or signed out. Your time is safe; try again.'
const MAYBE_STARTED = 'No answer from the server, so the timer may not have started. You may be offline or signed out. Try again.'
const PROBABLY_SAVED = 'That timer had already ended, so your first try was probably saved. Check your log.'

/** Takes a reading, unless a newer one is already known: a late answer must not bring back a timer that has ended. */
export function receive(state: FocusState, snapshot: FocusSnapshot, now: number): FocusState {
  if (snapshot.at < state.at) return state
  const sameTimer = snapshot.timer?.id === state.timer?.id
  // The result of the last timer stays until it is closed or a new timer starts. A question belongs to its own timer.
  const keepStep = sameTimer || (!snapshot.timer && (state.step?.type === 'message' || state.step?.type === 'subject'))
  return { ...state, timer: snapshot.timer, at: snapshot.at, clockOffset: snapshot.at - now, step: keepStep ? state.step : null }
}

export const begin = (state: FocusState, action: FocusAction): FocusState => ({ ...state, busy: action })

export const dismiss = (state: FocusState): FocusState => ({ ...state, step: null })

/** Replaces the subject question of `sessionId` by its result, unless something else is showing by now. */
export function answered(state: FocusState, sessionId: string, text: string): FocusState {
  if (state.step?.type !== 'subject' || state.step.question.sessionId !== sessionId) return state
  return { ...state, step: { type: 'message', tone: 'info', text } }
}

/** Applies the answer to an action. `reply` is undefined when none came, and `minutes` is the length that was sent. */
export function settle(state: FocusState, action: FocusAction, reply: FocusReply | undefined, now: number, minutes: number | null = null): FocusState {
  const kind = state.timer?.kind ?? 'study'
  const wasUnsure = state.step?.type === 'retry' && state.step.unsure
  const read = reply?.snapshot ? receive(state, reply.snapshot, now) : state
  const next = (step: FocusStep | null, ended = false): FocusState => ({ ...read, ...(ended && !reply?.snapshot ? { timer: null } : {}), busy: null, step })

  if (!reply || reply.status === 'failed' || reply.status === 'unknown') {
    const text = reply?.text ?? (action === 'start' ? MAYBE_STARTED : NO_ANSWER)
    return next(action === 'finish' ? { type: 'retry', text, minutes, unsure: wasUnsure || reply?.status !== 'failed' } : { type: 'message', tone: 'error', text })
  }
  switch (reply.status) {
    // The running timer says it all; without a reading of it, the text does.
    case 'started': return next(read.timer ? null : { type: 'message', tone: 'info', text: reply.text })
    case 'already_running': return next({ type: 'message', tone: 'error', text: reply.text })
    case 'updated': return next(null)
    case 'too_short': return next({ type: 'too-short', text: reply.text })
    case 'confirm_length': return next({ type: 'confirm-length', text: reply.text, max: reply.minutes ?? 1440 })
    case 'saved': return next(reply.question
      ? { type: 'subject', minutes: reply.minutes, timerId: state.timer?.id ?? null, question: reply.question }
      : { type: 'message', tone: 'info', text: reply.text, saved: { kind, minutes: reply.minutes } }, true)
    case 'discarded': return next({ type: 'message', tone: 'info', text: reply.text }, true)
    case 'missing': return next({ type: 'message', tone: 'error', text: wasUnsure ? PROBABLY_SAVED : reply.text }, true)
  }
}
