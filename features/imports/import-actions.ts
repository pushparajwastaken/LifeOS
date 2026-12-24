'use server'

import { revalidatePath } from 'next/cache'
import { actionSession, field, finisher, isUuid, requireId, type Finish } from '@/features/pillars/pillar-actions-kit'
import { getOwnedQuest } from '@/features/quests/quest-service'
import { canonicalizeUrl } from '@/features/resources/resource-domain'
import { BOOKMARK_LIMITS, parseBookmarksHtml, type ParseResult } from './bookmark-parser'
import { parseExtensionPayload } from './extension-payload'
import { importSelected } from './import-confirm-server'
import { chunk, chunkByLength, getOwnedRun } from './import-service'

const IMPORT_HOME = '/library/import'
const CHROME_PROVIDERS = ['chrome_html', 'chrome_extension'] as const
type ChromeProvider = (typeof CHROME_PROVIDERS)[number]

const finish: Finish = finisher('/library')

function safeFileName(name: string): string | null {
  const base = name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f]/g, '').trim() ?? ''
  return base ? base.slice(0, 255) : null
}

/** Step 1: parse an uploaded bookmark export on the server and stage its links for review. Nothing is imported yet. */
export async function stageChromeImportAction(formData: FormData): Promise<void> {
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) finish(IMPORT_HOME, 'import-no-file')
  if (file.size > BOOKMARK_LIMITS.maxBytes) finish(IMPORT_HOME, 'import-too-large')
  if (!/\.html?$/i.test(file.name)) finish(IMPORT_HOME, 'import-not-bookmarks')

  const parsed = parseBookmarksHtml(await file.text(), canonicalizeUrl)
  if ('error' in parsed) {
    finish(IMPORT_HOME, parsed.error === 'too_large' ? 'import-too-large' : parsed.error === 'empty' ? 'import-empty' : 'import-not-bookmarks')
  }
  if (parsed.bookmarks.length === 0) finish(IMPORT_HOME, 'import-empty')
  await stageParsedBookmarks('chrome_html', safeFileName(file.name), parsed, parsed.truncated ? 'import-staged-truncated' : 'import-staged')
}

/**
 * Step 1 (extension): bookmarks chosen and approved in the LifeOS Chrome extension arrive as JSON via the
 * import page. They are validated and re-canonicalised here, then staged exactly like an uploaded file.
 */
export async function stageExtensionImportAction(formData: FormData): Promise<void> {
  const parsed = parseExtensionPayload(formData.get('payload'), canonicalizeUrl)
  if ('error' in parsed) {
    finish(IMPORT_HOME, parsed.error === 'too_large' ? 'import-extension-too-large' : parsed.error === 'empty' ? 'import-empty' : 'import-extension-invalid')
  }
  await stageParsedBookmarks('chrome_extension', 'Chrome bookmarks (extension)', parsed, parsed.truncated ? 'import-staged-extension-truncated' : 'import-staged-extension')
}

async function stageParsedBookmarks(provider: ChromeProvider, fileName: string | null, parsed: ParseResult, successNotice: string): Promise<never> {
  const { supabase, userId } = await actionSession()
  // Looked up before the run exists, so a failure leaves nothing behind.
  const existing = new Set<string>()
  for (const part of chunkByLength(parsed.bookmarks.map((bookmark) => bookmark.canonical))) {
    const { data, error } = await supabase.from('learning_resources').select('canonical_url').eq('user_id', userId).in('canonical_url', part)
    if (error) finish(IMPORT_HOME, 'save-failed')
    for (const row of data as Array<{ canonical_url: string }>) existing.add(row.canonical_url)
  }

  const { data: run, error: runError } = await supabase.from('import_runs').insert({
    user_id: userId,
    provider,
    file_name: fileName,
    items_seen: parsed.total,
    items_staged: parsed.bookmarks.length,
    items_skipped: parsed.skippedUnsupported + parsed.duplicatesInFile,
  }).select('id').single()
  if (runError || !run) finish(IMPORT_HOME, 'save-failed')

  const rows = parsed.bookmarks.map((bookmark, position) => ({
    user_id: userId,
    import_run_id: run.id,
    position,
    url: bookmark.url,
    canonical_url: bookmark.canonical,
    title: bookmark.title,
    folder_path: bookmark.folderPath || null,
    resource_type: bookmark.inferredType,
    source_added_at: bookmark.addedAt,
    already_in_library: existing.has(bookmark.canonical),
  }))
  for (const part of chunk(rows, 500)) {
    const { error } = await supabase.from('import_candidates').insert(part)
    if (error) {
      await supabase.from('import_candidates').delete().eq('import_run_id', run.id).eq('user_id', userId)
      await supabase.from('import_runs').update({ status: 'failed', error_code: 'staging_failed' }).eq('id', run.id).eq('user_id', userId)
      finish(IMPORT_HOME, 'save-failed')
    }
  }
  finish(`${IMPORT_HOME}/${run.id}`, successNotice)
}

async function requireStagedRun(formData: FormData) {
  const runId = requireId(formData, 'runId', IMPORT_HOME)
  const context = await actionSession()
  const run = await getOwnedRun(context.supabase, context.userId, runId)
  if (!run) finish(IMPORT_HOME, 'record-not-found')
  if (run.status !== 'staged') finish(`${IMPORT_HOME}/${run.id}`, 'import-not-staged')
  if (!(CHROME_PROVIDERS as readonly string[]).includes(run.provider)) finish(IMPORT_HOME, 'record-not-found')
  if (new Date(run.expires_at).getTime() <= Date.now()) finish(IMPORT_HOME, 'import-expired')
  return { ...context, run }
}

/**
 * Step 2: import only the candidates the user selected. Candidate data is re-read from the database
 * (never trusted from the form). Existing resources are never overwritten: they only gain a source record.
 * If any step fails the staged links are kept and the same confirmation can be sent again.
 */
export async function confirmImportAction(formData: FormData): Promise<void> {
  const { supabase, userId, run } = await requireStagedRun(formData)
  const selectedIds = [...new Set(formData.getAll('candidate').filter(isUuid))]
  if (selectedIds.length === 0) finish(`${IMPORT_HOME}/${run.id}`, 'import-nothing-selected')
  const questId = field(formData, 'questId')
  const quest = isUuid(questId) ? await getOwnedQuest(supabase, userId, questId) : null
  if (questId && !quest)finish(`${IMPORT_HOME}/${run.id}`, 'record-not-found')

  const outcome = await importSelected(supabase, userId, run, selectedIds, quest?.id ?? null)
  if (outcome === 'completed' && quest) revalidatePath(`/quests/${quest.id}`)
  finish(`${IMPORT_HOME}/${run.id}`, `import-${outcome}`)
}

export async function cancelImportAction(formData: FormData): Promise<void> {
  const { supabase, userId, run } = await requireStagedRun(formData)
  await supabase.from('import_candidates').delete().eq('import_run_id', run.id).eq('user_id', userId)
  await supabase.from('import_runs').update({ status: 'cancelled' }).eq('id', run.id).eq('user_id', userId).eq('status', 'staged')
  finish(IMPORT_HOME, 'import-cancelled')
}
