'use server'

import { actionSession, field, finisher, isUuid, requireId, safeReturnPath, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import { getOwnedQuest } from '@/features/quests/quest-service'
import {
  canonicalizeUrl,
  getResourceStatusUpdate,
  resourceInputSchema,
  resourceStatusSchema,
  titleFromUrl,
} from './resource-domain'
import { findResourceByCanonical, getOwnedResource } from './resource-service'

const finish: Finish = finisher('/library', '/quests', '/learning')
const returnPath = (value: string) => safeReturnPath(value, ['library', 'quests'], '/library')

function readResourceInput(formData: FormData) {
  return resourceInputSchema.safeParse({
    url: field(formData, 'url'),
    title: field(formData, 'title'),
    resourceType: field(formData, 'resourceType'),
    category: field(formData, 'category'),
    notes: field(formData, 'notes'),
  })
}

async function attach(supabase: ActionSession['supabase'], userId: string, questId: string, resourceId: string) {
  const { error } = await supabase.from('quest_resources').insert({ user_id: userId, quest_id: questId, resource_id: resourceId })
  return !error || error.code === '23505'
}

export async function createResourceAction(formData: FormData): Promise<void> {
  const returnTo = returnPath(field(formData, 'returnTo'))
  const parsed = readResourceInput(formData)
  if (!parsed.success) finish(returnTo, 'input-invalid')
  const canonical = canonicalizeUrl(parsed.data.url)
  if (!canonical.ok) finish(returnTo, canonical.reason === 'unsupported_scheme' ? 'resource-unsafe-url' : 'resource-invalid-url')

  const { supabase, userId } = await actionSession()
  const questId = field(formData, 'questId')
  if (questId && (!isUuid(questId) || !(await getOwnedQuest(supabase, userId, questId)))) finish(returnTo, 'record-not-found')

  // Deduplicate on the canonical URL: an existing resource is reused, never overwritten.
  const existing = await findResourceByCanonical(supabase, userId, canonical.value.canonical)
  if (existing) {
    if (questId) await attach(supabase, userId, questId, existing.id)
    finish(questId ? returnTo : `/library/${existing.id}`, questId ? 'resource-exists-attached' : 'resource-exists')
  }

  const { data, error } = await supabase.from('learning_resources').insert({
    user_id: userId,
    url: canonical.value.url,
    canonical_url: canonical.value.canonical,
    url_source: 'user',
    title: parsed.data.title ?? titleFromUrl(canonical.value),
    title_source: 'user',
    resource_type: parsed.data.resourceType ?? canonical.value.inferredType,
    origin: 'manual',
    category: parsed.data.category,
    notes: parsed.data.notes,
  }).select('id').single()
  if (error?.code === '23505') {
    const raced = await findResourceByCanonical(supabase, userId, canonical.value.canonical)
    if (raced) finish(`/library/${raced.id}`, 'resource-exists')
  }
  if (error || !data) finish(returnTo, 'save-failed')
  if (questId) {
    const attached = await attach(supabase, userId, questId, data.id)
    finish(returnTo, attached ? 'resource-added-attached' : 'resource-added-unattached')
  }
  finish(returnTo === '/library' ? `/library/${data.id}` : returnTo, 'resource-added')
}

async function requireOwnedResource(formData: FormData) {
  const resourceId = requireId(formData, 'resourceId', '/library')
  const returnTo = returnPath(field(formData, 'returnTo') || `/library/${resourceId}`)
  const context = await actionSession()
  const resource = await getOwnedResource(context.supabase, context.userId, resourceId)
  if (!resource) finish('/library', 'record-not-found')
  return { ...context, resource, returnTo }
}

export async function updateResourceAction(formData: FormData): Promise<void> {
  const { supabase, userId, resource, returnTo } = await requireOwnedResource(formData)
  const parsed = readResourceInput(formData)
  if (!parsed.success) finish(returnTo, 'input-invalid')
  const canonical = canonicalizeUrl(parsed.data.url)
  if (!canonical.ok) finish(returnTo, canonical.reason === 'unsupported_scheme' ? 'resource-unsafe-url' : 'resource-invalid-url')
  if (canonical.value.canonical !== resource.canonical_url) {
    const other = await findResourceByCanonical(supabase, userId, canonical.value.canonical)
    if (other && other.id !== resource.id) finish(returnTo, 'resource-url-taken')
  }
  const urlChanged = canonical.value.url !== resource.url
  const { data, error } = await supabase.from('learning_resources').update({
    url: canonical.value.url,
    canonical_url: canonical.value.canonical,
    ...(urlChanged ? { url_source: 'user' } : {}),
    title: parsed.data.title ?? resource.title,
    ...(parsed.data.title && parsed.data.title !== resource.title ? { title_source: 'user' } : {}),
    resource_type: parsed.data.resourceType ?? resource.resource_type,
    category: parsed.data.category,
    notes: parsed.data.notes,
  }).eq('id', resource.id).eq('user_id', userId).select('id').maybeSingle()
  finish(returnTo, error?.code === '23505' ? 'resource-url-taken' : error || !data ? 'save-failed' : 'resource-updated')
}

export async function setResourceStatusAction(formData: FormData): Promise<void> {
  const { supabase, userId, resource, returnTo } = await requireOwnedResource(formData)
  const status = resourceStatusSchema.safeParse(field(formData, 'status'))
  if (!status.success) finish(returnTo, 'input-invalid')
  if (status.data === resource.status) finish(returnTo, 'resource-updated')
  const { data, error } = await supabase.from('learning_resources').update(getResourceStatusUpdate(status.data, new Date()))
    .eq('id', resource.id).eq('user_id', userId).select('id').maybeSingle()
  finish(returnTo, error || !data ? 'save-failed' : `resource-${status.data.replace('_', '-')}`)
}

export async function deleteResourceAction(formData: FormData): Promise<void> {
  const { supabase, userId, resource } = await requireOwnedResource(formData)
  if (field(formData, 'confirm') !== 'delete') finish(`/library/${resource.id}`, 'delete-unconfirmed')
  // Quest links and source records cascade; learning sessions keep their minutes and lose only the link.
  const { data, error } = await supabase.from('learning_resources').delete().eq('id', resource.id).eq('user_id', userId).select('id').maybeSingle()
  if (error || !data) finish(`/library/${resource.id}`, 'save-failed')
  finish('/library', 'resource-deleted')
}

async function readLink(formData: FormData) {
  const returnTo = returnPath(field(formData, 'returnTo'))
  const resourceId = requireId(formData, 'resourceId', returnTo)
  const questId = requireId(formData, 'questId', returnTo)
  const context = await actionSession()
  const [resource, quest] = await Promise.all([
    getOwnedResource(context.supabase, context.userId, resourceId),
    getOwnedQuest(context.supabase, context.userId, questId),
  ])
  if (!resource || !quest) finish(returnTo, 'record-not-found')
  return { ...context, resourceId, questId, returnTo }
}

export async function attachResourceToQuestAction(formData: FormData): Promise<void> {
  const { supabase, userId, resourceId, questId, returnTo } = await readLink(formData)
  const ok = await attach(supabase, userId, questId, resourceId)
  finish(returnTo, ok ? 'resource-attached' : 'save-failed')
}

export async function detachResourceFromQuestAction(formData: FormData): Promise<void> {
  const { supabase, userId, resourceId, questId, returnTo } = await readLink(formData)
  const { error } = await supabase.from('quest_resources').delete().eq('quest_id', questId).eq('resource_id', resourceId).eq('user_id', userId)
  finish(returnTo, error ? 'save-failed' : 'resource-detached')
}
