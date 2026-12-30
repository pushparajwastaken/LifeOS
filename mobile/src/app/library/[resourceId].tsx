import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import { logSessionAction } from '@/features/learning/learning-actions'
import { SESSION_TYPE_LABELS, formatDuration, type SessionType } from '@/features/learning/learning-domain'
import { plural } from '@/features/pillars/pillar-domain'
import { attachResourceToQuestAction, deleteResourceAction, detachResourceFromQuestAction, setResourceStatusAction, updateResourceAction } from '@/features/resources/resource-actions'
import { RESOURCE_STATUSES, RESOURCE_STATUS_LABELS, RESOURCE_TYPE_LABELS } from '@/features/resources/resource-domain'
import { moment } from '../../data/clock'
import { optionsFrom } from '../../data/form-fields'
import { pickOne } from '../../data/knowledge'
import { sessionFields } from '../../data/learning'
import { ORIGIN_LABELS, loadResource, resourceFields, siteOf } from '../../data/library'
import { askToDelete } from '../../ui/ask'
import { Body, Button, Choices, Heading, Notice } from '../../ui/controls'
import { Entry, WebLink } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

export default function ResourcePage() {
  const router = useRouter()
  const { resourceId } = useLocalSearchParams<{ resourceId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadResource(client, userId, resourceId), [resourceId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Resource" section={section}>{data ? <Body>This resource is no longer here.</Body> : null}</Page>

  const { detail: { resource, quests, questOptions, sources, sessions, minutesAllTime, hasLoadError }, timeZone, today, nowTime } = data
  const form = { run, busy }
  const here = { resourceId, returnTo: `/library/${resourceId}` }
  const day = (iso: string) => moment(iso, timeZone, { month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <Page title="Resource" section={section}>
      {hasLoadError ? <Notice tone="error" text="Some details could not be read." /> : null}
      <Heading>{resource.title}</Heading>
      <Body muted>{[RESOURCE_TYPE_LABELS[resource.resource_type], resource.category, siteOf(resource.url), `saved ${day(resource.created_at)}`, resource.completed_at ? `completed ${day(resource.completed_at)}` : null].filter(Boolean).join(', ')}</Body>
      <WebLink label="Open link" url={resource.url} />
      {resource.notes ? <Body>{resource.notes}</Body> : null}
      <Choices label="Status" options={optionsFrom(RESOURCE_STATUSES, RESOURCE_STATUS_LABELS)} value={[resource.status]} onChange={([status]) => { if (!busy && status !== resource.status) void run(setResourceStatusAction, { ...here, status }) }} />

      <Heading>Learning sessions</Heading>
      <Body>{minutesAllTime ? `${formatDuration(minutesAllTime)} across ${plural(sessions.length, 'session')}` : 'No sessions logged yet'}</Body>
      <Fold label="Log a session">
        <Form fields={sessionFields({ timeZone, today, nowTime, quests: quests.map((quest) => ({ ...quest, status: 'active' })), fixed: 'resource' })} hidden={here} action={logSessionAction} submit="Log session" {...form} />
      </Fold>
      <View>
        {sessions.slice(0, 10).map((session) => (
          <Entry key={session.id} title={session.topic ?? quests.find(({ id }) => id === session.quest_id)?.title ?? 'Learning session'}
            detail={`${formatDuration(session.duration_minutes)}, ${SESSION_TYPE_LABELS[session.session_type as SessionType] ?? session.session_type}, ${day(session.started_at)}`} />
        ))}
      </View>

      <Heading>Side quests</Heading>
      {quests.map((quest) => (
        <View key={quest.id}>
          <Entry title={quest.title} onPress={() => router.push({ pathname: '/quests/[questId]', params: { questId: quest.id } })} />
          <Button plain label="Detach" hint={quest.title} disabled={busy} onPress={() => void run(detachResourceFromQuestAction, { ...here, questId: quest.id })} />
        </View>
      ))}
      {questOptions.length ? <Fold label="Attach to a quest"><Form fields={[pickOne('questId', 'Quest', questOptions)]} hidden={here} action={attachResourceToQuestAction} submit="Attach" {...form} /></Fold> : null}

      {sources.length ? <Heading>Imported from</Heading> : null}
      {sources.map((source) => <Body key={`${source.provider}-${source.first_seen_at}`}>{ORIGIN_LABELS[source.provider] ?? source.provider}, first seen {day(source.first_seen_at)}</Body>)}

      <Fold label="Edit resource"><Form fields={resourceFields(resource)} hidden={here} action={updateResourceAction} submit="Save resource" {...form} /></Fold>
      <Button plain label="Delete resource" disabled={busy} onPress={() => askToDelete(`“${resource.title}”`, () => void run(deleteResourceAction, { resourceId, confirm: 'delete' }).then((path) => { if (path === '/library') router.back() }),
        'Learning sessions that used it are kept. This cannot be undone.')} />
    </Page>
  )
}
