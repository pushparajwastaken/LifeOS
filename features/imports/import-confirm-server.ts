import 'server-only'

import type { createClient } from '@/lib/supabase/server'
import { canonicalizeUrl, titleFromUrl, type ResourceType } from '@/features/resources/resource-domain'
import { CANDIDATE_SELECT, chunk, chunkByLength, type ImportCandidate, type ImportRun } from './import-service'

type Supabase = Awaited<ReturnType<typeof createClient>>
type ResourceRow = { id: string; canonical_url: string; origin: string; created_at: string }

export type ImportOutcome = 'completed' | 'incomplete' | 'nothing-selected' | 'not-staged'

/**
 * Imports the selected staged links. Every step can be repeated without creating duplicates, and the staged
 * links are removed only after everything is saved, so after 'incomplete' the user can simply confirm again.
 */
export async function importSelected(supabase: Supabase, userId: string, run: ImportRun, selectedIds: readonly string[], questId: string | null): Promise<ImportOutcome> {
  const candidates: ImportCandidate[] = []
  for (const part of chunk(selectedIds, 100)) {
    const { data, error } = await supabase.from('import_candidates').select(CANDIDATE_SELECT).eq('import_run_id', run.id).eq('user_id', userId).in('id', part)
    if (error) return 'incomplete'
    candidates.push(...(data as ImportCandidate[]))
  }
  if (candidates.length === 0) return 'nothing-selected'

  const resources = await saveResources(supabase, userId, run, candidates)
  if (!resources) return 'incomplete'
  if (!(await saveSources(supabase, userId, run, candidates, resources))) return 'incomplete'
  if (questId) {
    const links = [...resources.values()].map((resource) => ({ user_id: userId, quest_id: questId, resource_id: resource.id }))
    for (const part of chunk(links, 500)) {
      const { error } = await supabase.from('quest_resources').upsert(part, { onConflict: 'quest_id,resource_id', ignoreDuplicates: true })
      if (error) return 'incomplete'
    }
  }

  // Created by this run, in this attempt or an earlier one that stopped partway. Both times are the database's.
  const imported = [...resources.values()].filter((resource) => resource.origin === run.provider && Date.parse(resource.created_at) >= Date.parse(run.created_at)).length
  const { data: finished, error: finishError } = await supabase.from('import_runs').update({
    status: 'completed',
    completed_at: new Date().toISOString(),
    items_imported: imported,
    items_duplicate: candidates.length - imported,
  }).eq('id', run.id).eq('user_id', userId).eq('status', 'staged').select('id').maybeSingle()
  if (finishError) return 'incomplete'
  if (!finished) return 'not-staged'

  // Everything is saved, and staged rows are never shown for a completed run, so this is not a failed import.
  const { error: cleanupError } = await supabase.from('import_candidates').delete().eq('import_run_id', run.id).eq('user_id', userId)
  if (cleanupError) console.error('[LifeOS] Staged links of a completed import were not removed:', cleanupError.code)
  return 'completed'
}

/** The resource for every candidate, by canonical URL; null when any of them could not be saved or found. */
async function saveResources(supabase: Supabase, userId: string, run: ImportRun, candidates: readonly ImportCandidate[]): Promise<Map<string, ResourceRow> | null> {
  const select = 'id,canonical_url,origin,created_at'
  const byCanonical = new Map<string, ResourceRow>()
  const add = (rows: unknown) => { for (const row of rows as ResourceRow[]) byCanonical.set(row.canonical_url, row) }

  // ON CONFLICT DO NOTHING keeps existing (possibly user-edited) resources untouched; only new rows come back.
  for (const part of chunk(candidates, 500)) {
    const rows = part.map((candidate) => {
      const canonical = canonicalizeUrl(candidate.url)
      return {
        user_id: userId,
        url: candidate.url,
        canonical_url: candidate.canonical_url,
        url_source: 'chrome',
        title: candidate.title ?? (canonical.ok ? titleFromUrl(canonical.value) : candidate.canonical_url).slice(0, 500),
        title_source: 'chrome',
        resource_type: candidate.resource_type as ResourceType,
        origin: run.provider,
      }
    })
    const { data, error } = await supabase.from('learning_resources').upsert(rows, { onConflict: 'user_id,canonical_url', ignoreDuplicates: true }).select(select)
    if (error) return null
    add(data)
  }

  const existing = candidates.map((candidate) => candidate.canonical_url).filter((url) => !byCanonical.has(url))
  for (const part of chunkByLength(existing)) {
    const { data, error } = await supabase.from('learning_resources').select(select).eq('user_id', userId).in('canonical_url', part)
    if (error) return null
    add(data)
  }
  return candidates.every((candidate) => byCanonical.has(candidate.canonical_url)) ? byCanonical : null
}

/** Records where each resource came from. */
async function saveSources(supabase: Supabase, userId: string, run: ImportRun, candidates: readonly ImportCandidate[], resources: ReadonlyMap<string, ResourceRow>): Promise<boolean> {
  const now = new Date().toISOString()
  const rows = candidates.map((candidate) => ({
    user_id: userId,
    resource_id: resources.get(candidate.canonical_url)?.id,
    provider: run.provider,
    external_id: candidate.canonical_url,
    source_url: candidate.url,
    source_title: candidate.title,
    provider_metadata: candidate.folder_path ? { folder_path: candidate.folder_path } : {},
    import_run_id: run.id,
    first_seen_at: now,
    last_seen_at: now,
  }))
  for (const part of chunk(rows, 500)) {
    const { error } = await supabase.from('resource_source_records').upsert(part, { onConflict: 'user_id,provider,external_id', ignoreDuplicates: true })
    if (error) return false
  }
  return true
}
