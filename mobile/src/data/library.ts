// What the Library screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { RESOURCE_LIMITS, RESOURCE_STATUSES, RESOURCE_STATUS_LABELS, RESOURCE_TYPES, RESOURCE_TYPE_LABELS, type ResourceFilters } from '@/features/resources/resource-domain'
import { getLibraryData, getResourceDetailData, type Resource } from '@/features/resources/resource-service'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'

export const STATUS_FILTERS: Array<{ value: ResourceFilters['status']; label: string }> = [
  { value: 'active', label: 'To learn' }, ...RESOURCE_STATUSES.map((value) => ({ value, label: RESOURCE_STATUS_LABELS[value] })), { value: 'all', label: 'All' },
]
export const loadLibrary = (client: SupabaseClient, userId: string, filters: ResourceFilters) => getLibraryData(client, userId, filters)
export const loadResource = async (client: SupabaseClient, userId: string, resourceId: string) => ({ detail: await getResourceDetailData(client, userId, resourceId), ...(await clock(client, userId)) })

/** `short` leaves out the category and notes, for adding a link from a quest. */
export const resourceFields = (resource?: Resource, short = false): FormField[] => [
  { name: 'url', label: 'Link', kind: 'link', required: true, max: RESOURCE_LIMITS.url, placeholder: 'https://', value: asText(resource?.url) },
  { name: 'title', label: 'Title', max: RESOURCE_LIMITS.title, placeholder: resource ? undefined : 'Taken from the link if empty', value: asText(resource?.title) },
  { name: 'resourceType', label: 'Type', kind: 'choice', options: [...(resource ? [] : [{ value: '', label: 'Detect from link' }]), ...optionsFrom(RESOURCE_TYPES, RESOURCE_TYPE_LABELS)], value: asText(resource?.resource_type) },
  ...(short ? [] : [
    { name: 'category', label: 'Category (optional)', max: RESOURCE_LIMITS.category, value: asText(resource?.category) },
    { name: 'notes', label: 'Notes', kind: 'long', max: RESOURCE_LIMITS.notes, value: asText(resource?.notes) },
  ] satisfies FormField[]),
]

export const ORIGIN_LABELS: Record<string, string> = { manual: 'Added by you', chrome_html: 'Chrome bookmarks import', chrome_extension: 'Chrome extension', youtube: 'YouTube', x: 'X' }
/** The website behind a saved link. */
export function siteOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}
