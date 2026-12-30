import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { logSessionAction } from '@/features/learning/learning-actions'
import { formatDuration, weeklyTargetAttainment } from '@/features/learning/learning-domain'
import { createNoteAction, linkNoteToQuestAction, unlinkNoteFromQuestAction } from '@/features/notes/note-actions'
import { NOTE_LIMITS } from '@/features/notes/note-domain'
import { plural } from '@/features/pillars/pillar-domain'
import {
  addMilestoneAction, addObjectiveAction, deleteMilestoneAction, deleteObjectiveAction, deleteQuestAction, setQuestStatusAction, toggleMilestoneAction, toggleObjectiveAction,
  updateMilestoneAction, updateObjectiveAction, updateQuestAction,
} from '@/features/quests/quest-actions'
import { QUEST_DIFFICULTY_LABELS, QUEST_PILLAR_LABELS, QUEST_STATUS_LABELS, QUEST_STRUCTURE_LABELS, getAllowedQuestTransitions } from '@/features/quests/quest-domain'
import { attachResourceToQuestAction, createResourceAction, detachResourceFromQuestAction } from '@/features/resources/resource-actions'
import { RESOURCE_STATUS_LABELS, RESOURCE_TYPE_LABELS } from '@/features/resources/resource-domain'
import { moment } from '../../data/clock'
import { readableDate } from '../../data/form-fields'
import { pickOne } from '../../data/knowledge'
import { sessionFields } from '../../data/learning'
import { resourceFields } from '../../data/library'
import { loadQuest, moveLabel, objectiveFields, questFields, questMilestoneFields, questProgressText } from '../../data/quests'
import { askToDelete } from '../../ui/ask'
import { Body, Button, Heading, Notice, ProgressBar } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { SessionEntry } from '../../ui/session-entry'
import { TaskLine } from '../../ui/task-line'
import { useSection } from '../../ui/use-section'

export default function QuestPage() {
  const router = useRouter()
  const { questId } = useLocalSearchParams<{ questId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadQuest(client, userId, questId), [questId])
  const section = useSection(load)
  const { data, busy, run } = section
  const [editing, setEditing] = useState<string | null>(null)
  if (!data?.detail) return <Page title="Side quest" section={section}>{data ? <Body>This quest is no longer here.</Body> : null}</Page>

  const { detail: { quest, objectives, milestones, notes, noteOptions, progress, sessions, resources, hasLoadError }, timeZone, today, nowTime } = data
  const form = { run, busy }
  const here = { questId, returnTo: `/quests/${questId}` }
  const target = weeklyTargetAttainment(sessions.minutesThisWeek, quest.weekly_target_minutes)
  const facts = [
    QUEST_STATUS_LABELS[quest.status], QUEST_PILLAR_LABELS[quest.pillar], QUEST_STRUCTURE_LABELS[quest.structure], quest.category, quest.difficulty ? QUEST_DIFFICULTY_LABELS[quest.difficulty] : null,
    quest.target_date ? `target ${readableDate(quest.target_date)}` : null, quest.completed_at ? `completed ${moment(quest.completed_at, timeZone, { month: 'short', day: 'numeric', year: 'numeric' })}` : null,
  ]
  const edit = (id: string) => setEditing(editing === id ? null : id)
  const context = { timeZone, today, nowTime, quests: [{ id: quest.id, title: quest.title, status: quest.status }], resources: resources.attached }
  return (
    <Page title="Side quest" section={section}>
      {hasLoadError ? <Notice tone="error" text="Part of this quest could not be read." /> : null}
      <Heading>{quest.title}</Heading>
      <Body muted>{facts.filter(Boolean).join(', ')}</Body>
      {quest.description ? <Body>{quest.description}</Body> : null}
      {progress.kind === 'milestones' && progress.total ? <ProgressBar label={questProgressText(progress)} percent={progress.percent ?? 0} /> : null}
      <Body>{questProgressText(progress)}</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {getAllowedQuestTransitions(quest.status).map((to) => <Button key={to} plain label={moveLabel(quest.status, to)} disabled={busy} onPress={() => void run(setQuestStatusAction, { questId, status: to })} />)}
      </View>

      <Heading>Learning sessions</Heading>
      {target.target ? <ProgressBar label={`${formatDuration(target.minutes)} of ${formatDuration(target.target)} this week`} percent={target.percent ?? 0} /> : null}
      <Body>{formatDuration(sessions.minutesThisWeek)}{target.target ? ` of ${formatDuration(target.target)}` : ''} this week. All time: {formatDuration(sessions.minutesAllTime)}, {plural(sessions.sessionCount, 'session')}.</Body>
      <Fold plain={false} label="Log a session"><Form fields={sessionFields({ ...context, fixed: 'quest' })} hidden={here} action={logSessionAction} submit="Log session" {...form} /></Fold>
      <View>{sessions.recent.map((session) => <SessionEntry key={session.id} session={session} context={context} busy={busy} run={run} />)}</View>

      <Heading>Objectives</Heading>
      <Fold label="Add an objective"><Form fields={objectiveFields()} hidden={{ questId }} action={addObjectiveAction} submit="Add objective" {...form} /></Fold>
      <View>
        {objectives.map(({ id, title, achieved_at: done }) => (
          <View key={id} style={{ gap: 8 }}>
            <TaskLine title={title} checked={done !== null} busy={busy} detail={done ? `Achieved ${moment(done, timeZone, { month: 'short', day: 'numeric' })}` : undefined} onOpen={() => edit(id)}
              onCheck={() => void run(toggleObjectiveAction, { questId, objectiveId: id, achieved: String(done === null) })} onDelete={() => askToDelete(`“${title}”`, () => void run(deleteObjectiveAction, { questId, objectiveId: id }))} />
            {editing === id ? <Form fields={objectiveFields(title)} hidden={{ questId, objectiveId: id }} action={updateObjectiveAction} submit="Save objective" {...form} onSaved={() => setEditing(null)} /> : null}
          </View>
        ))}
      </View>

      <Heading>{quest.structure === 'structured' ? 'Milestones' : 'Optional milestones'}</Heading>
      <Fold label="Add a milestone"><Form fields={questMilestoneFields()} hidden={{ questId }} action={addMilestoneAction} submit="Add milestone" {...form} /></Fold>
      <View>
        {milestones.map((milestone) => (
          <View key={milestone.id} style={{ gap: 8 }}>
            <TaskLine title={milestone.title} checked={milestone.completed_at !== null} busy={busy} onOpen={() => edit(milestone.id)}
              detail={[milestone.due_on ? `Due ${readableDate(milestone.due_on)}` : null, milestone.description].filter(Boolean).join('. ') || undefined}
              onCheck={() => void run(toggleMilestoneAction, { questId, milestoneId: milestone.id, completed: String(milestone.completed_at === null) })}
              onDelete={() => askToDelete(`“${milestone.title}”`, () => void run(deleteMilestoneAction, { questId, milestoneId: milestone.id }))} />
            {editing === milestone.id ? <Form fields={questMilestoneFields(milestone)} hidden={{ questId, milestoneId: milestone.id }} action={updateMilestoneAction} submit="Save milestone" {...form} onSaved={() => setEditing(null)} /> : null}
          </View>
        ))}
      </View>

      <Heading>Resources</Heading>
      {resources.attached.map((resource) => (
        <View key={resource.id}>
          <Entry title={resource.title} detail={`${RESOURCE_TYPE_LABELS[resource.resource_type]}, ${RESOURCE_STATUS_LABELS[resource.status]}`} onPress={() => router.push({ pathname: '/library/[resourceId]', params: { resourceId: resource.id } })} />
          <Button plain label="Detach" hint={resource.title} disabled={busy} onPress={() => void run(detachResourceFromQuestAction, { ...here, resourceId: resource.id })} />
        </View>
      ))}
      {resources.options.length ? <Fold label="Attach a saved resource"><Form fields={[pickOne('resourceId', 'Resource', resources.options)]} hidden={here} action={attachResourceToQuestAction} submit="Attach" {...form} /></Fold> : null}
      <Fold label="Add a new link"><Form fields={resourceFields(undefined, true)} hidden={here} action={createResourceAction} submit="Save and attach" {...form} /></Fold>

      <Heading>Notes</Heading>
      {notes.map((note) => (
        <View key={note.id}>
          <Entry title={note.title} onPress={() => router.push({ pathname: '/knowledge/[noteId]', params: { noteId: note.id } })} />
          <Button plain label="Unlink" hint={note.title} disabled={busy} onPress={() => void run(unlinkNoteFromQuestAction, { ...here, noteId: note.id })} />
        </View>
      ))}
      <Fold label="Write a note">
        <Form fields={[{ name: 'title', label: 'Title', required: true, max: NOTE_LIMITS.title }, { name: 'body', label: 'Note', kind: 'long', max: NOTE_LIMITS.body }]} hidden={{ ...here, noteType: 'research' }} action={createNoteAction} submit="Save note" {...form} />
      </Fold>
      {noteOptions.length ? <Fold label="Link an existing note"><Form fields={[pickOne('noteId', 'Note', noteOptions)]} hidden={here} action={linkNoteToQuestAction} submit="Link note" {...form} /></Fold> : null}

      <Fold label="Edit quest"><Form fields={questFields(quest)} hidden={{ questId }} action={updateQuestAction} submit="Save quest" {...form} /></Fold>
      <Button plain label="Delete quest" disabled={busy} onPress={() => askToDelete(`“${quest.title}”`, () => void run(deleteQuestAction, { questId, confirm: 'delete' }).then((path) => { if (path === '/quests') router.back() }),
        'Its objectives and milestones are deleted too. Notes are kept. This cannot be undone.')} />
    </Page>
  )
}
