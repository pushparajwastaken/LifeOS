import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { createResourceAction } from '@/features/resources/resource-actions'
import { RESOURCE_STATUS_LABELS, RESOURCE_TYPES, RESOURCE_TYPE_LABELS, type ResourceFilters } from '@/features/resources/resource-domain'
import { optionsFrom, savedId } from '../../data/form-fields'
import { linkOptions } from '../../data/learning'
import { STATUS_FILTERS, loadLibrary, resourceFields, siteOf } from '../../data/library'
import { Body, Choices, LinkRow, Notice } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { LongChoice } from '../../ui/long-choice'
import { Page } from '../../ui/page'
import { SearchBox } from '../../ui/search-box'
import { useSection } from '../../ui/use-section'

export default function Library() {
  const router = useRouter()
  const [filters, setFilters] = useState<ResourceFilters>({ status: 'active', type: 'all', questId: null, query: null })
  const load = useCallback((client: SupabaseClient, userId: string) => loadLibrary(client, userId, filters), [filters])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data) return <Page title="Library" section={section}>{null}</Page>

  const change = (next: Partial<ResourceFilters>) => setFilters((now) => ({ ...now, ...next }))
  const open = (resourceId: string) => router.push({ pathname: '/library/[resourceId]', params: { resourceId } })
  return (
    <Page title="Library" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some resources could not be read." /> : null}
      <Body>{data.counts.saved + data.counts.in_progress} to learn, {data.counts.completed} completed</Body>
      <Fold plain={false} label="Add resource">
        <Form fields={resourceFields()} hidden={{ returnTo: '/library' }} action={createResourceAction} submit="Save resource" run={run} busy={busy} onSaved={(path) => { const id = savedId(path, '/library'); if (id) open(id) }} />
      </Fold>
      <SearchBox label="Search resources" query={filters.query ?? ''} onSearch={(query) => change({ query: query || null })} />
      <Choices label="Show" options={STATUS_FILTERS} value={[filters.status]} onChange={([status]) => change({ status: status as ResourceFilters['status'] })} />
      <Fold label="More filters">
        <Choices label="Type" options={[{ value: 'all', label: 'All types' }, ...optionsFrom(RESOURCE_TYPES, RESOURCE_TYPE_LABELS)]} value={[filters.type]} onChange={([type]) => change({ type: type as ResourceFilters['type'] })} />
        {data.quests.length ? <LongChoice label="Quest" options={linkOptions('Any quest', data.quests)} value={filters.questId ?? ''} onChange={(questId) => change({ questId: questId || null })} /> : null}
      </Fold>
      {data.resources.length === 0 ? <Body muted>{filters.query || filters.type !== 'all' || filters.questId ? 'No resources match these filters.' : 'Nothing saved here yet.'}</Body> : null}
      <View>
        {data.resources.map((resource) => (
          <Entry key={resource.id} title={resource.title} onPress={() => open(resource.id)}
            detail={[RESOURCE_STATUS_LABELS[resource.status], RESOURCE_TYPE_LABELS[resource.resource_type], resource.category, siteOf(resource.url), ...resource.quests.map(({ title }) => title)].filter(Boolean).join(', ')} />
        ))}
      </View>
      {data.truncated ? <Body muted>Showing the 300 most recent matches. Search or filter to narrow the list.</Body> : null}
      <LinkRow title="Import bookmarks" onPress={() => router.push('/library/import')} />
    </Page>
  )
}
