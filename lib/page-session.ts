import 'server-only'

import { cache } from 'react'
import { redirect } from 'next/navigation'
import { requireProfile } from '@/lib/profile'
import { classifyAuth } from '@/lib/supabase/route-decision'
import { createClient } from '@/lib/supabase/server'

/** The signed-in user and their client. Redirects to /login without a session; throws if sign-in can't be checked. */
export async function requireUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (user) return { supabase, user }
  if (classifyAuth(user, error) === 'unavailable') throw new Error('The sign-in service could not be reached.')
  redirect('/login')
}

/**
 * Signed-in context for an app page. Actions use `actionSession` and `localClock` from the actions kit instead.
 * Read once per request, although a page and its title both ask for it.
 */
export const getPageSession = cache(async () => {
  const { supabase, user } = await requireUser()
  const { displayName, timeZone, preferences } = await requireProfile(supabase, user.id)

  const metadataName = user.user_metadata?.display_name
  const fallbackName = typeof metadataName === 'string' && metadataName.trim() ? metadataName.trim() : 'Your space'

  return {
    supabase,
    userId: user.id,
    userName: displayName && displayName !== 'Your space' ? displayName : fallbackName,
    userEmail: user.email ?? '',
    /** The stored profile name exactly as saved (may be the 'Your space' default or empty). */
    profileDisplayName: displayName || null,
    timeZone,
    preferences,
    /** Which menu and screens to show, for `<AppShell layout>`. */
    layout: preferences.layout,
  }
})
