// What the bookmark import screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { getImportHistory, getImportRunData, type ImportCandidate, type ImportRun } from '@/features/imports/import-service'
import type { PickedFile } from '../platform/run-action'
import { clock } from './clock'

export const RUN_STATUS_LABELS: Record<ImportRun['status'], string> = { staged: 'Waiting for your review', completed: 'Imported', failed: 'Failed', cancelled: 'Cancelled', expired: 'Expired' }
export const loadImports = async (client: SupabaseClient, userId: string) => ({ ...(await getImportHistory(client, userId)), ...(await clock(client, userId)) })
export const loadImport = async (client: SupabaseClient, userId: string, runId: string) => ({ detail: await getImportRunData(client, userId, runId), ...(await clock(client, userId)) })
export const runName = (run: ImportRun) => run.file_name ?? (run.provider === 'chrome_extension' ? 'Chrome bookmarks (extension)' : 'Bookmarks file')

/** Android doesn't always give a picked document its name. The picker only offers web pages, and the file's text is checked. */
export function bookmarksFile({ name, size, text }: PickedFile): PickedFile {
  let shown = name
  try { shown = decodeURIComponent(name) } catch { /* Not encoded. */ }
  shown = shown.split(/[/:]/).pop() ?? ''
  return { name: /\.html?$/i.test(shown) ? shown : 'Bookmarks.html', size, text }
}

export function byFolder(candidates: readonly ImportCandidate[]): Array<{ folder: string; items: ImportCandidate[] }> {
  const folders = new Map<string, ImportCandidate[]>()
  for (const candidate of candidates) {
    const folder = candidate.folder_path ?? 'No folder'
    const items = folders.get(folder)
    if (items) items.push(candidate)
    else folders.set(folder, [candidate])
  }
  return [...folders].map(([folder, items]) => ({ folder, items }))
}
/** New links are chosen until the person says otherwise. `picked` holds only what they changed. */
export const isChosen = (picked: Readonly<Record<string, boolean>>, candidate: ImportCandidate) => picked[candidate.id] ?? !candidate.already_in_library
