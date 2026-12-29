// What the running-timer bar knows, and how each answer from the server changes it. Pure TypeScript (node:test loads it).
import type { FocusKind, FocusTimer } from './focus-domain.ts'

/** A reading of the timer, with the server time (ms) just before it was read. */
export type FocusSnapshot = { timer: FocusTimer | null; at: number }

export type FocusReply = {
  /** `failed`: nothing changed. `unknown`: the database did not answer, so it may have changed. */
  status: 'updated' | 'saved' | 'discarded' | 'missing' | 'too_short' | 'confirm_length' | 'failed' | 'unknown'
  text: string
  minutes: number | null
  /** The timer after the action, or null when it was not read. */
  snapshot: FocusSnapshot | null
}

export type FocusAction = 'running' | 'finish' | 'discard'

export type FocusStep =
  | { type: 'message'; tone: 'info' | 'error'; text: string; saved?: { kind: FocusKind; minutes: number | null } }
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
const PROBABLY_SAVED = 'That timer had already ended, so your first try was probably saved. Check your log.'

/** Takes a reading, unless a newer one is already known: a late answer must not bring back a timer that has ended. */
export function receive(state: FocusState, snapshot: FocusSnapshot, now: number): FocusState {
  if (snapshot.at < state.at) return state
  const sameTimer = snapshot.timer?.id === state.timer?.id
  // The result of the last timer stays until it is closed or a new timer starts. A question belongs to its own timer.
  const keepStep = sameTimer || (!snapshot.timer && state.step?.type === 'message')
  return { ...state, timer: snapshot.timer, at: snapshot.at, clockOffset: snapshot.at - now, step: keepStep ? state.step : null }
}

export const begin = (state: FocusState, action: FocusAction): FocusState => ({ ...state, busy: action })

export const dismiss = (state: FocusState): FocusState => ({ ...state, step: null })

/** Applies the answer to an action. `reply` is undefined when none came, and `minutes` is the length that was sent. */
export function settle(state: FocusState, action: FocusAction, reply: FocusReply | undefined, now: number, minutes: number | null = null): FocusState {
  const kind = state.timer?.kind ?? 'study'
  const wasUnsure = state.step?.type === 'retry' && state.step.unsure
  const read = reply?.snapshot ? receive(state, reply.snapshot, now) : state
  const next = (step: FocusStep | null, ended = false): FocusState => ({ ...read, ...(ended && !reply?.snapshot ? { timer: null } : {}), busy: null, step })

  if (!reply || reply.status === 'failed' || reply.status === 'unknown') {
    const text = reply?.text ?? NO_ANSWER
    return next(action === 'finish' ? { type: 'retry', text, minutes, unsure: wasUnsure || reply?.status !== 'failed' } : { type: 'message', tone: 'error', text })
  }
  switch (reply.status) {
    case 'updated': return next(null)
    case 'too_short': return next({ type: 'too-short', text: reply.text })
    case 'confirm_length': return next({ type: 'confirm-length', text: reply.text, max: reply.minutes ?? 1440 })
    case 'saved': return next({ type: 'message', tone: 'info', text: reply.text, saved: { kind, minutes: reply.minutes } }, true)
    case 'discarded': return next({ type: 'message', tone: 'info', text: reply.text }, true)
    case 'missing': return next({ type: 'message', tone: 'error', text: wasUnsure ? PROBABLY_SAVED : reply.text }, true)
  }
}
