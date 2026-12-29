import type { createClient } from '@/lib/supabase/server'
import { uuidSchema } from '@/features/quests/quest-domain'
import type { BoardPeriod, GroupMember } from './group-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type GroupSummary = { group_id: string; name: string; members: number; is_manager: boolean; active_now: number }
export type BoardRow = { place: number; profile_id: string; public_name: string; seconds: number; is_me: boolean }
export type GroupInvite = { token: string; expires_at: string | null }
export type SharingProfile = { public_name: string; show_subject: boolean }
export type InvitedGroup = { group_id: string; name: string; members: number; already_member: boolean }

/** The user's groups. Throws when they can't be read, so an outage never looks like having no groups. */
export async function getMyGroups(supabase: Supabase): Promise<GroupSummary[]> {
  const { data, error } = await supabase.rpc('lifeos_my_groups')
  if (error) throw new Error('The groups could not be read.')
  return ((data ?? []) as GroupSummary[]).map((row) => ({ ...row, members: Number(row.members), active_now: Number(row.active_now) }))
}

/** The name and choices the user shares with, or null when they have not chosen a public name. */
export async function getSharingProfile(supabase: Supabase, userId: string): Promise<SharingProfile | null> {
  const { data, error } = await supabase.from('public_profiles').select('public_name,show_subject').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('The sharing choices could not be read.')
  return data ? { public_name: data.public_name, show_subject: data.show_subject } : null
}

/** Everyone in a group and their timer. Null when it can't be read; empty when the user is not in the group. */
export async function getMembers(supabase: Supabase, groupId: string): Promise<GroupMember[] | null> {
  const { data, error } = await supabase.rpc('lifeos_group_status', { p_group_id: groupId })
  if (error) return null
  return ((data ?? []) as GroupMember[]).map((row) => ({ ...row, today_seconds: Number(row.today_seconds) }))
}

async function getBoard(supabase: Supabase, groupId: string, period: BoardPeriod): Promise<BoardRow[] | 'failed'> {
  const { data, error } = await supabase.rpc('lifeos_leaderboard', { p_period: period, p_kind: 'all', p_group_id: groupId })
  if (error) return 'failed'
  return ((data ?? []) as BoardRow[]).map(({ place, profile_id, public_name, seconds, is_me }) => ({ place: Number(place), profile_id, public_name, seconds: Number(seconds), is_me }))
}

/** The group's working or expired invitation. Only its manager can read it. */
async function getInvite(supabase: Supabase, userId: string, groupId: string): Promise<GroupInvite | null | 'failed'> {
  const { data, error } = await supabase.from('group_invites').select('token,expires_at').eq('group_id', groupId).eq('user_id', userId).maybeSingle()
  if (error) return 'failed'
  return data ? { token: data.token, expires_at: data.expires_at } : null
}

/** One group, or null when the user is not in it. A part that can't be read is 'failed', and the rest still shows. */
export async function getGroupPage(supabase: Supabase, userId: string, groupId: string, period: BoardPeriod) {
  const group = (await getMyGroups(supabase)).find((row) => row.group_id === groupId)
  if (!group) return null
  const [members, board, invite] = await Promise.all([
    getMembers(supabase, groupId),
    getBoard(supabase, groupId, period),
    group.is_manager ? getInvite(supabase, userId, groupId) : null,
  ])
  return { group, members: members ?? 'failed' as const, board, invite, loadedAt: new Date().toISOString() }
}

export type GroupPageData = NonNullable<Awaited<ReturnType<typeof getGroupPage>>>

/** What an invitation leads to; `group` is null when it does not work any more. Reading it never joins. */
export async function getInvitation(supabase: Supabase, userId: string, token: string): Promise<{ group: InvitedGroup | null; profile: SharingProfile | null }> {
  if (!uuidSchema.safeParse(token).success) return { group: null, profile: null }
  const [{ data, error }, profile] = await Promise.all([
    supabase.rpc('lifeos_group_invite_info', { p_token: token }),
    getSharingProfile(supabase, userId),
  ])
  if (error) throw new Error('The invitation could not be read.')
  const row = ((data ?? []) as InvitedGroup[])[0]
  return { group: row ? { ...row, members: Number(row.members) } : null, profile }
}
