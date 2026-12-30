import type { SupabaseClient } from '@supabase/supabase-js'

let current: SupabaseClient | null = null

/** Sets the signed-in client that the shared services and actions use. */
export function setClient(client: SupabaseClient | null): void {
  current = client
}

export async function createClient(): Promise<SupabaseClient> {
  if (!current) throw new Error('The database client is not ready.')
  return current
}
