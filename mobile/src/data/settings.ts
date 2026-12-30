// What the Settings screen shows, and the data export. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_DISPLAY_NAME, EXPORT_LIMITS, EXPORT_TABLES, LEGACY_TIME_ZONE_NAMES, PROFILE_LIMITS, isValidTimeZone } from '@/features/settings/settings-domain'
import { fetchAllRows } from '@/lib/paging'
import { requireProfile, type Profile } from '@/lib/profile'
import type { FormField } from './form-fields'
import TIME_ZONES from './time-zones.json' with { type: 'json' }

export const loadSettings = (client: SupabaseClient, userId: string) => requireProfile(client, userId)

const zoneName = (zone: string) => zone.replaceAll('_', ' ')
const currentName = (zone: string) => LEGACY_TIME_ZONE_NAMES[zone] ?? zone
/** The phone's own timezone, if it is one LifeOS can save. */
export function phoneTimeZone(reported = Intl.DateTimeFormat().resolvedOptions().timeZone): string | null {
  const zone = currentName(reported)
  return isValidTimeZone(zone) ? zone : null
}
/** The website asks the browser for the list. Android's JavaScript has no such list, so the app brings it. */
export const profileFields = ({ displayName, timeZone }: Profile): FormField[] => [
  { name: 'displayName', label: 'Display name', max: PROFILE_LIMITS.displayName, value: displayName === DEFAULT_DISPLAY_NAME ? '' : displayName, placeholder: 'How LifeOS greets you' },
  { name: 'timeZone', label: 'Timezone', kind: 'choice', required: true, value: timeZone, options: [...new Set([...TIME_ZONES, timeZone])].map((value) => ({ value, label: zoneName(value) })), hint: 'Changing it moves where days and weeks begin. Saved records keep their exact times.' },
]
export const phoneZoneOffer = (timeZone: string, phone = phoneTimeZone()) => (phone && phone !== currentName(timeZone) ? { zone: phone, label: `Use this phone's timezone: ${zoneName(phone)}` } : null)

/** The same file as the website's "Download my data", from the phone's copy, so it also has changes not sent yet. */
export async function exportData(client: SupabaseClient, user: { id: string; email: string }, now: Date): Promise<string> {
  const tables: Record<string, { rows: unknown[]; truncated: boolean; error?: string }> = {}
  for (const { table, owner, order } of EXPORT_TABLES) {
    const { data, error, truncated } = await fetchAllRows(() => client.from(table).select('*').eq(owner, user.id), { max: EXPORT_LIMITS.maxRowsPerTable, key: order })
    tables[table] = { rows: data, truncated, ...(error ? { error: 'could_not_read' } : {}) }
  }
  return JSON.stringify({ format: 'lifeos-export', version: 1, exportedAt: now.toISOString(), account: { id: user.id, email: user.email || null }, tables }, null, 2)
}
