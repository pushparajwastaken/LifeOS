// Study groups: names, invitations and how a member's timer reads. Pure TypeScript (node:test loads it).
// Mirrors the checks in 20261229110000_sharing_and_rankings.sql; tests/group-domain.test.mjs reads that file.
import { z } from 'zod'

export const GROUP_LIMITS = { name: 80, members: 50, groups: 20, inviteDays: 365, defaultInviteDays: 7 } as const

export const BOARD_PERIODS = ['day', 'week', 'month', 'year'] as const
export type BoardPeriod = (typeof BOARD_PERIODS)[number]
export const BOARD_PERIOD_LABELS: Record<BoardPeriod, string> = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }

export const parseBoardPeriod = (value: string | undefined): BoardPeriod => BOARD_PERIODS.find((period) => period === value) ?? 'day'

/** Control, invisible and text-reversing characters, which could make a name look like another one. */
const HIDDEN = /[\p{Cc}\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/u
/** At least one character that can be seen. Joiners are allowed inside a name, because Indic scripts and emoji need them. */
const VISIBLE = /[^\s\u00A0\u115F\u1160\u200C\u200D\u2800\u3164\uFFA0]/u

export const groupNameSchema = z.string().trim()
  .refine((name) => [...name].length <= GROUP_LIMITS.name, 'Too long')
  .refine((name) => VISIBLE.test(name) && !HIDDEN.test(name), 'Invalid name')

/** Days until an invitation expires, or null for one that does not. An empty box is an error, not "never". */
export const inviteDaysSchema = z.object({ days: z.string().trim(), never: z.string() }).transform(({ days, never }, ctx) => {
  if (never === 'yes') return null
  const count = /^\d{1,3}$/.test(days) ? Number(days) : 0
  if (count >= 1 && count <= GROUP_LIMITS.inviteDays) return count
  ctx.addIssue({ code: 'custom', message: 'Choose 1 to 365 days' })
  return z.NEVER
})

export const invitePath = (token: string) => `/groups/join/${token}`

export type GroupMember = {
  profile_id: string
  public_name: string
  is_me: boolean
  is_manager: boolean
  kind: 'study' | 'work' | null
  state: 'focus' | 'break' | 'paused' | null
  /** Only for study timers of members who allow it. */
  subject: string | null
  focused_seconds: number | null
  today_seconds: number
}

/** What a refresh of the member list came back with. `gone`: removed from the group, or it was deleted. */
export type GroupRefresh = { status: 'ok'; members: GroupMember[]; loadedAt: string } | { status: 'failed' } | { status: 'gone' }

export function formatFocus(seconds: number): string {
  if (seconds > 0 && seconds < 60) return 'under 1 min'
  const minutes = Math.floor(seconds / 60)
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

export type MemberStatus = { state: 'active' | 'break' | 'paused' | 'idle'; label: string; detail: string | null }

export function memberStatus({ kind, state, subject, focused_seconds }: Pick<GroupMember, 'kind' | 'state' | 'subject' | 'focused_seconds'>): MemberStatus {
  if (!state) return { state: 'idle', label: 'Idle', detail: null }
  const focused = formatFocus(focused_seconds ?? 0)
  if (state === 'focus') return { state: 'active', label: kind === 'work' ? 'Working' : 'Studying', detail: subject ? `${subject} · ${focused}` : focused }
  return { state, label: state === 'break' ? 'On a break' : 'Paused', detail: `${focused} of focus so far` }
}
