import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { createQuestAction } from '@/features/quests/quest-actions'
import { QUEST_PILLAR_LABELS, QUEST_STATUS_LABELS } from '@/features/quests/quest-domain'
import { readableDate, savedId } from '../../data/form-fields'
import { QUEST_FILTERS, loadQuests, questFields, questProgressText } from '../../data/quests'
import { Body, Choices, Notice } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

export default function Quests() {
  const router = useRouter()
  const section = useSection(loadQuests)
  const { data, busy, run } = section
  const [filter, setFilter] = useState('all')
  if (!data) return <Page title="Side quests" section={section}>{null}</Page>

  const listed = data.quests.filter(({ status }) => filter === 'all' || status === filter)
  const open = (questId: string) => router.push({ pathname: '/quests/[questId]', params: { questId } })
  return (
    <Page title="Side quests" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some quests could not be read." /> : null}
      <Fold plain={false} label="Start a quest">
        <Form fields={questFields()} action={createQuestAction} submit="Create quest" run={run} busy={busy} onSaved={(path) => { const id = savedId(path, '/quests'); if (id) open(id) }} />
      </Fold>
      {data.quests.length ? <Choices label="Show" options={QUEST_FILTERS} value={[filter]} onChange={([next]) => setFilter(next)} /> : null}
      {listed.length === 0 ? <Body muted>{data.quests.length ? 'No quests with this status.' : 'No side quests yet.'}</Body> : null}
      <View>
        {listed.map((quest) => (
          <Entry key={quest.id} title={quest.title} onPress={() => open(quest.id)}
            detail={[QUEST_STATUS_LABELS[quest.status], QUEST_PILLAR_LABELS[quest.pillar], questProgressText(quest.progress), quest.target_date ? `target ${readableDate(quest.target_date)}` : null].filter(Boolean).join(', ')} />
        ))}
      </View>
    </Page>
  )
}
