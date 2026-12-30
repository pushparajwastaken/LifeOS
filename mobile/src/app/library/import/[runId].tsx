import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { cancelImportAction, confirmImportAction } from '@/features/imports/import-actions'
import type { ImportCandidate } from '@/features/imports/import-service'
import { RESOURCE_TYPE_LABELS, type ResourceType } from '@/features/resources/resource-domain'
import { moment } from '../../../data/clock'
import { RUN_STATUS_LABELS, byFolder, isChosen, loadImport, runName } from '../../../data/imports'
import { linkOptions } from '../../../data/learning'
import { siteOf } from '../../../data/library'
import { Body, Button, Heading, Notice } from '../../../ui/controls'
import { Fold } from '../../../ui/form'
import { LongChoice } from '../../../ui/long-choice'
import { Page } from '../../../ui/page'
import { TaskLine } from '../../../ui/task-line'
import { useSection } from '../../../ui/use-section'

const SHOWN = 50

export default function ImportPage() {
  const router = useRouter()
  const { runId } = useLocalSearchParams<{ runId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadImport(client, userId, runId), [runId])
  const section = useSection(load)
  const { data, busy, run } = section
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [questId, setQuestId] = useState('')
  if (!data?.detail) return <Page title="Import" section={section}>{data ? <Body>This import is no longer here.</Body> : null}</Page>

  const { detail: { run: item, candidates, quests, hasLoadError }, timeZone } = data
  const chosen = candidates.filter((candidate) => isChosen(picked, candidate))
  const pick = (items: readonly ImportCandidate[], choose: (candidate: ImportCandidate) => boolean) =>
    setPicked((now) => ({ ...now, ...Object.fromEntries(items.map((candidate) => [candidate.id, choose(candidate)])) }))
  if (item.status !== 'staged') return (
    <Page title="Import" section={section}>
      <Heading>{RUN_STATUS_LABELS[item.status]}</Heading>
      <Body muted>{runName(item)}</Body>
      {item.status === 'completed'
        ? <Body>{`New resources: ${item.items_imported}\nAlready in your library: ${item.items_duplicate}\nSkipped: ${item.items_skipped}`}</Body>
        : <Body>Links wait for 24 hours. Choose the file again to start over.</Body>}
      <Button label="Open library" onPress={() => router.dismissTo('/library')} />
    </Page>
  )

  return (
    <Page title="Import" section={section}>
      {hasLoadError ? <Notice tone="error" text="Some links could not be read." /> : null}
      <Heading>Choose what to import</Heading>
      <Body>{chosen.length} of {candidates.length} links chosen. {item.items_skipped > 0 ? `${item.items_skipped} were skipped because they repeat or cannot be saved. ` : ''}Review them before {moment(item.expires_at, timeZone)}.</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button plain label="All new" onPress={() => pick(candidates, (candidate) => !candidate.already_in_library)} />
        <Button plain label="Everything" onPress={() => pick(candidates, () => true)} />
        <Button plain label="None" onPress={() => pick(candidates, () => false)} />
      </View>
      {byFolder(candidates).map(({ folder, items }) => <Folder key={folder} folder={folder} items={items} picked={picked} pick={pick} />)}
      {quests.length ? <LongChoice label="Also attach them to a side quest" options={linkOptions('No quest', quests)} value={questId} onChange={setQuestId} /> : null}
      <Button label={busy ? 'Importing…' : `Import ${chosen.length}`} disabled={busy || chosen.length === 0} onPress={() => void run(confirmImportAction, { runId, questId, candidate: chosen.map(({ id }) => id) })} />
      <Button plain label="Cancel import" disabled={busy} onPress={() => void run(cancelImportAction, { runId }).then((path) => { if (path) router.back() })} />
    </Page>
  )
}

/** Folders start closed and show their links in steps, because a file can hold thousands. */
function Folder({ folder, items, picked, pick }: {
  folder: string; items: readonly ImportCandidate[]; picked: Readonly<Record<string, boolean>>; pick: (items: readonly ImportCandidate[], choose: (candidate: ImportCandidate) => boolean) => void
}) {
  const [shown, setShown] = useState(SHOWN)
  const count = items.filter((candidate) => isChosen(picked, candidate)).length
  return (
    <Fold label={`${folder}: ${count} of ${items.length}`}>
      <Button plain label={count === items.length ? 'Choose none' : 'Choose all'} hint={folder} onPress={() => pick(items, () => count !== items.length)} />
      <View>
        {items.slice(0, shown).map((candidate) => {
          const chosen = isChosen(picked, candidate)
          return (
            <TaskLine key={candidate.id} title={candidate.title ?? candidate.url} checked={chosen} say={{ on: 'Leave out', off: 'Import' }} busy={false} onCheck={() => pick([candidate], () => !chosen)}
              detail={[RESOURCE_TYPE_LABELS[candidate.resource_type as ResourceType] ?? candidate.resource_type, siteOf(candidate.url), candidate.already_in_library ? 'already saved' : null].filter(Boolean).join(', ')} />
          )
        })}
      </View>
      {items.length > shown ? <Button plain label={`Show more of ${items.length - shown}`} hint={folder} onPress={() => setShown(shown + SHOWN)} /> : null}
    </Fold>
  )
}
