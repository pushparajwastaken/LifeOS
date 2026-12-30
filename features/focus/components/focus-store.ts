'use client'

import { useSyncExternalStore } from 'react'
import { useOwnerEpoch } from '@/features/quick-add/components/command-button'
import { withTimeout } from '@/lib/with-timeout'
import { loadFocusAction } from '../focus-actions'
import { NO_FOCUS, answered, begin, dismiss, receive, settle, type FocusAction, type FocusReply, type FocusSnapshot, type FocusState } from '../focus-control'

// The shell is drawn again on every page, so what it knows about the timer is kept here: the bar stays on screen
// while pages change, and only the first page has to wait for it. It is forgotten when someone else may be using
// this tab (`epoch`, the same rule as the search dialog).

const ANSWER_WAIT_MS = 20_000

let state = NO_FOCUS
let epoch = 0
let readAt = Number.NEGATIVE_INFINITY
let reading = false
const listeners = new Set<() => void>()

function change(next: FocusState) {
  if (next === state) return
  state = next
  listeners.forEach((listener) => listener())
}

/** Makes the store belong to `current`. False when the caller is still showing the previous person's page. */
function belongsTo(current: number): boolean {
  if (current < epoch) return false
  if (current > epoch) {
    epoch = current
    readAt = Number.NEGATIVE_INFINITY
    reading = false
    change(NO_FOCUS)
  }
  return true
}

/** Takes a reading that a page already made. */
export function takeFocusReading(current: number, snapshot: FocusSnapshot) {
  if (!belongsTo(current)) return
  readAt = Date.now()
  change(receive(state, snapshot, Date.now()))
}

/** Reads the timer again when the last reading is older than `maxAgeMs`. A failed reading changes nothing. */
export async function refreshFocus(current: number, maxAgeMs: number) {
  if (!belongsTo(current) || reading || state.busy || Date.now() - readAt < maxAgeMs) return
  reading = true
  const snapshot = await withTimeout(loadFocusAction(), ANSWER_WAIT_MS).catch(() => null)
  if (current !== epoch) return
  reading = false
  if (snapshot) takeFocusReading(current, snapshot)
}

/** Runs one action at a time and applies its answer. A lost connection counts as no answer. */
export async function runFocusAction(action: FocusAction, send: () => Promise<FocusReply>, minutes: number | null = null) {
  if (state.busy) return
  const current = epoch
  change(begin(state, action))
  const reply = await withTimeout(send(), ANSWER_WAIT_MS).catch(() => undefined)
  if (current === epoch) change(settle(state, action, reply, Date.now(), minutes))
}

export const dismissFocusStep = () => change(dismiss(state))
export const answerSubjectQuestion = (sessionId: string, text: string) => change(answered(state, sessionId, text))

// The timer in the database doesn't know its to-do, so this browser remembers it. Without it, only the session gets
// the subject. The server checks that the to-do is the user's.
const TASK_KEY = 'lifeos-focus-task'

/** Starts the timer for a to-do. */
export function startTaskFocus(taskId: string, send: () => Promise<FocusReply>) {
  return runFocusAction('start', async () => {
    const reply = await send()
    const timerId = reply.status === 'started' ? reply.snapshot?.timer?.id : null
    try {
      if (timerId) localStorage.setItem(TASK_KEY, JSON.stringify({ timerId, taskId }))
    } catch { /* Storage can be full or turned off. */ }
    return reply
  })
}

/** The to-do that `timerId` was started for, when it was started in this browser. */
export function taskOfTimer(timerId: string | null): string | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(TASK_KEY) ?? 'null') as { timerId?: unknown; taskId?: unknown } | null
    return timerId && saved?.timerId === timerId && typeof saved.taskId === 'string' ? saved.taskId : undefined
  } catch {
    return undefined
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The timer as this tab knows it, and the epoch to pass to the functions above. */
export function useFocus(): { state: FocusState; epoch: number } {
  const current = useOwnerEpoch()
  const known = useSyncExternalStore(subscribe, () => (current === epoch ? state : NO_FOCUS), () => NO_FOCUS)
  return { state: known, epoch: current }
}

function subscribeToSeconds(listener: () => void) {
  const timer = setInterval(listener, 250)
  return () => clearInterval(timer)
}
const still = () => () => {}
const thisSecond = () => Math.floor(Date.now() / 1000) * 1000

/** This device's clock in ms, renewed every second while `ticking`. */
export const useSeconds = (ticking: boolean) => useSyncExternalStore(ticking ? subscribeToSeconds : still, thisSecond, () => 0)
