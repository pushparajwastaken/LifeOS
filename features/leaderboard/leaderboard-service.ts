import 'server-only'

import { uuidSchema } from '@/features/quests/quest-domain'
import type { createClient } from '@/lib/supabase/server'
import type { Kind, Period } from './leaderboard-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type BoardRow = { place: number; profileId: string; name: string; seconds: number; isMe: boolean }
export type Leaderboard = {
  /** The first 100 places, then the user's own row when it is further down. */
  rows: BoardRow[]
  me: BoardRow | null
  participants: number
}

export type PeriodStanding = { period: Period; seconds: number; place: number | null; participants: number }
export type PublicProfile = {
  name: string
  isMe: boolean
  /** False only for the owner: nobody else gets a hidden profile. */
  visible: boolean
  periods: PeriodStanding[]
}

type BoardRecord = { place: number; profile_id: string; public_name: string; seconds: number; participants: number; is_me: boolean }
type ProfileRecord = { public_name: string; is_me: boolean; on_leaderboard: boolean; period: Period; seconds: number; place: number | null; participants: number }

/** The app-wide board. Only the database function can read other people's totals; it returns no account ids. */
export async function getLeaderboard(supabase: Supabase, period: Period, kind: Kind): Promise<Leaderboard> {
  const { data, error } = await supabase.rpc('lifeos_leaderboard', { p_period: period, p_kind: kind, p_group_id: null })
  if (error) throw new Error('The leaderboard could not be read.')
  const records = (data ?? []) as BoardRecord[]
  const rows = records.map((row) => ({ place: row.place, profileId: row.profile_id, name: row.public_name, seconds: row.seconds, isMe: row.is_me }))
  return { rows, me: rows.find((row) => row.isMe) ?? null, participants: records[0]?.participants ?? 0 }
}

/** A profile the user may see, or null. Hidden and unknown profiles look the same on purpose. */
export async function getPublicProfile(supabase: Supabase, profileId: string): Promise<PublicProfile | null> {
  if (!uuidSchema.safeParse(profileId).success) return null
  const { data, error } = await supabase.rpc('lifeos_public_profile', { p_profile_id: profileId })
  if (error) throw new Error('The profile could not be read.')
  const records = (data ?? []) as ProfileRecord[]
  if (records.length === 0) return null
  const { public_name: name, is_me: isMe, on_leaderboard: visible } = records[0]
  return { name, isMe, visible, periods: records.map(({ period, seconds, place, participants }) => ({ period, seconds, place, participants })) }
}
