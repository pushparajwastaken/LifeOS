import 'server-only'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getLocalDateKey } from '@/features/habits/habit-domain'
import { zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { uuidSchema } from '@/features/quests/quest-domain'
import { getPageSession, requireUser } from '@/lib/page-session'
import { readProfile } from '@/lib/profile'

// Shared by every module's server actions: form fields, ids, the session, the user's date, and the closing redirect.

/** String value of a form field ('' when missing or not a string). */
export function field(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}

export const isUuid = (value: unknown): value is string => uuidSchema.safeParse(value).success

const withNotice = (path: string, notice: string) => `${path}${path.includes('?') ? '&' : '?'}notice=${notice}`

export type Finish = (path: string, notice: string, anchor?: string) => never

/** A module's closing step: refreshes `routes` (and the pages under them), then redirects with a notice. */
export function finisher(...routes: string[]): Finish {
  return (path, notice, anchor = '') => {
    for (const route of routes) revalidatePath(route, route === '/' ? 'page' : 'layout')
    redirect(`${withNotice(path, notice)}${anchor}`)
  }
}

/** Refreshes the module that `path` belongs to, and Home, then redirects with a notice. */
export function finish(path: string, notice: string, anchor = ''): never {
  const close: Finish = finisher(`/${path.split(/[/?]/)[1] ?? ''}`, '/')
  close(path, notice, anchor)
}

/** `value` when it is a record page (`/section/<uuid>`) in one of `sections`, otherwise `fallback`. */
export function safeReturnPath(value: string, sections: readonly string[], fallback: string): string {
  const [, section, id, ...rest] = value.split('/')
  return value.startsWith('/') && sections.includes(section) && isUuid(id) && rest.length === 0 ? value : fallback
}

/** A uuid from the form, or a redirect to `fallback` with record-not-found. */
export function requireId(formData: FormData, name: string, fallback: string): string {
  const id = field(formData, name)
  if (!isUuid(id)) finish(fallback, 'record-not-found')
  return id
}

/** The signed-in user for an action. An action that works with dates also needs `localClock`. */
export async function actionSession() {
  const { supabase, user } = await requireUser()
  return { supabase, userId: user.id }
}

export type ActionSession = Awaited<ReturnType<typeof actionSession>>

/**
 * The user's timezone and today's date there. When the profile can't be read, nothing is saved: the action ends
 * at `path` with save-failed, because a guessed timezone would put the entry on the wrong day.
 */
export async function localClock({ supabase, userId }: ActionSession, path: string, anchor = '') {
  const profile = await readProfile(supabase, userId)
  if (!profile) redirect(`${withNotice(path, 'save-failed')}${anchor}`)
  return { timeZone: profile.timeZone, today: getLocalDateKey(new Date(), profile.timeZone) }
}

/** Page session plus today's local date, for the pillar pages. */
export async function pillarSession() {
  const session = await getPageSession()
  return { ...session, today: getLocalDateKey(new Date(), session.timeZone) }
}

/** Local date + time in the profile timezone as an instant; null when it is in the future. */
export function pastInstant(date: string, time: string, timeZone: string): string | null {
  const iso = zonedLocalToUtcIso(date, time, timeZone)
  return Date.parse(iso) > Date.now() + 60_000 ? null : iso
}
