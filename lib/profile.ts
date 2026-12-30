import { normalizeTimeZone } from '../features/habits/habit-domain.ts'
import { readPreferences, type Preferences } from '../features/settings/preferences-domain.ts'

type ProfileResult = { data: { display_name?: unknown; timezone?: unknown; preferences?: unknown } | null; error: unknown }
type ProfileQuery = { select(columns: string): { eq(column: string, value: string): { maybeSingle(): PromiseLike<ProfileResult> } } }

export type Profile = {
  /** The stored name exactly as saved, trimmed; may be the 'Your space' default or empty. */
  displayName: string
  /** UTC when the user has not saved a timezone. */
  timeZone: string
  preferences: Preferences
}

/**
 * The user's profile, or null when it could not be read (after one retry). Null must never be treated as UTC:
 * dates worked out from it would land on the wrong day. A user with no saved timezone gets a normal result.
 */
export async function readProfile(supabase: { from(table: string): unknown }, userId: string): Promise<Profile | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data, error } = await (supabase.from('profiles') as ProfileQuery).select('display_name,timezone,preferences').eq('id', userId).maybeSingle()
    if (error) continue
    return {
      displayName: typeof data?.display_name === 'string' ? data.display_name.trim() : '',
      timeZone: normalizeTimeZone(typeof data?.timezone === 'string' ? data.timezone : null),
      preferences: readPreferences(data?.preferences),
    }
  }
  return null
}

/** For pages: showing forms with the wrong day would save wrong dates, so the page fails instead. */
export async function requireProfile(supabase: { from(table: string): unknown }, userId: string): Promise<Profile> {
  const profile = await readProfile(supabase, userId)
  if (!profile) throw new Error('The profile could not be read.')
  return profile
}
