'use client'

import { saveDeviceTimeZoneAction } from '../device-timezone-actions'
import { deviceTimeZone } from '../settings-domain'

// Sends the device's timezone once per page load and user. The shell is drawn again on every page, so what has been
// sent is kept here. Whatever reads the timezone in the browser waits for this first.

/** Shorter than the wait in the quick add dialog, so a lost answer does not make that one give up too. */
const ANSWER_WAIT_MS = 10_000

type Send = (zone: string) => Promise<'saved' | 'kept' | 'failed'>

/** True when the server decided. No answer, a lost connection and `failed` can be tried again. */
async function decided(send: Send, zone: string, waitMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<'failed'>((resolve) => { timer = setTimeout(() => resolve('failed'), waitMs) })
  try {
    return await Promise.race([send(zone), limit]) !== 'failed'
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** The returned function never rejects. After a failure, the next call for the same user sends again. */
export function createZoneSettler(send: Send, detect: () => unknown, waitMs = ANSWER_WAIT_MS): (user: string) => Promise<void> {
  let latest: { user: string; done: Promise<void> } | null = null
  return (user) => {
    if (latest?.user === user) return latest.done
    const entry = { user, done: Promise.resolve() }
    latest = entry
    const zone = deviceTimeZone(detect())
    if (zone) {
      entry.done = decided(send, zone, waitMs).then((settled) => {
        if (!settled && latest === entry) latest = null
      })
    }
    return entry.done
  }
}

export const settleDeviceTimeZone = createZoneSettler(saveDeviceTimeZoneAction, () => Intl.DateTimeFormat().resolvedOptions().timeZone)

/** Runs `read` once the profile has its timezone, so a new user's first dates are not worked out in UTC. */
export async function readAfterSettling<T>(user: string | null, read: () => Promise<T>, settle = settleDeviceTimeZone): Promise<T> {
  if (user) await settle(user)
  return read()
}
