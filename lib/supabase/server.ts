import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { neonEnabled } from '@/lib/neon/session'

export async function createClient() {
  if (neonEnabled()) return (await import('@/lib/neon/client')).createNeonClient()

  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { secure: process.env.NODE_ENV === 'production' },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Server Components cannot set cookies; the proxy refreshes sessions.
          }
        },
      },
    },
  )
}
