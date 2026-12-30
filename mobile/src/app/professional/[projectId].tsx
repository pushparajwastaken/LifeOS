import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import { formatMinutes, plural } from '@/features/pillars/pillar-domain'
import {
  addMilestoneAction, addProjectTaskAction, deleteMilestoneAction, deleteProfessionalEntryAction, deleteProjectAction, deleteProjectTaskAction,
  logCodingAction, logShippedAction, setMilestoneStatusAction, setProjectStatusAction, setProjectTaskStatusAction, updateProjectAction,
} from '@/features/professional/professional-actions'
import { MILESTONE_STATUSES, PROJECT_STATUSES, PROJECT_STATUS_LABELS, PROJECT_TASK_STATUSES, WORK_STATUS_LABELS } from '@/features/professional/professional-domain'
import { moment } from '../../data/clock'
import { optionsFrom, readableDate } from '../../data/form-fields'
import { capital, codingFields, loadProject, milestoneFields, projectFields, projectTaskFields, shippedFields } from '../../data/professional'
import { askToDelete } from '../../ui/ask'
import { Body, Button, Choices, Heading, Notice, ProgressBar } from '../../ui/controls'
import { Entry, WebLink } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

export default function ProjectPage() {
  const router = useRouter()
  const { projectId } = useLocalSearchParams<{ projectId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadProject(client, userId, projectId), [projectId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Project" section={section}>{data ? <Body>This project is no longer here.</Body> : null}</Page>

  const { detail: { project, milestones, tasks, progress, coding, codingMinutes, shipped, hasLoadError }, timeZone } = data
  const here = { projectId, returnTo: 'project' }
  const ordered = [...tasks.filter(({ status }) => status !== 'done'), ...tasks.filter(({ status }) => status === 'done')]
  const milestoneTitle = new Map(milestones.map(({ id, title }) => [id, title]))
  const facts = [project.started_on ? `Started ${readableDate(project.started_on)}` : null, project.due_on ? `Due ${readableDate(project.due_on)}` : null, `${formatMinutes(codingMinutes)} of building`]
  return (
    <Page title="Project" section={section}>
      {hasLoadError ? <Notice tone="error" text="Part of this project could not be read." /> : null}
      <Heading>{project.name}</Heading>
      <Body muted>{facts.filter(Boolean).join(', ')}</Body>
      {project.description ? <Body>{project.description}</Body> : null}
      <WebLink label="Open project link" url={project.repository_url} />
      {progress.percent === null ? null : <ProgressBar label={`${progress.done} of ${plural(progress.total, 'task')} done`} percent={progress.percent} />}
      <Choices label="Status" options={optionsFrom(PROJECT_STATUSES, PROJECT_STATUS_LABELS)} value={[project.status]} onChange={([status]) => { if (!busy && status !== project.status) void run(setProjectStatusAction, { projectId, status }) }} />

      <Heading>Tasks</Heading>
      <Fold label="Add a task"><Form fields={projectTaskFields(milestones)} hidden={{ projectId }} action={addProjectTaskAction} submit="Add task" run={run} busy={busy} /></Fold>
      {tasks.length === 0 ? <Body muted>No tasks yet.</Body> : null}
      <View>
        {ordered.map((task) => (
          <Entry key={task.id} title={task.title} busy={busy} onDelete={() => void run(deleteProjectTaskAction, { projectId, taskId: task.id })}
            detail={[WORK_STATUS_LABELS[task.status], `${capital(task.priority)} priority`, task.due_on ? `due ${readableDate(task.due_on)}` : null, task.milestone_id ? milestoneTitle.get(task.milestone_id) : null].filter(Boolean).join(', ')}>
            <Choices label="Status" options={optionsFrom(PROJECT_TASK_STATUSES, WORK_STATUS_LABELS)} value={[task.status]} onChange={([status]) => { if (!busy && status !== task.status) void run(setProjectTaskStatusAction, { projectId, taskId: task.id, status }) }} />
          </Entry>
        ))}
      </View>

      <Heading>Milestones</Heading>
      <Fold label="Add a milestone"><Form fields={milestoneFields} hidden={{ projectId }} action={addMilestoneAction} submit="Add milestone" run={run} busy={busy} /></Fold>
      <View>
        {milestones.map((milestone) => (
          <Entry key={milestone.id} title={milestone.title} busy={busy} deleteDetail="Its tasks are kept. This cannot be undone." onDelete={() => void run(deleteMilestoneAction, { projectId, milestoneId: milestone.id })}
            detail={[WORK_STATUS_LABELS[milestone.status], plural(tasks.filter((task) => task.milestone_id === milestone.id).length, 'task'), milestone.due_on ? `due ${readableDate(milestone.due_on)}` : null].filter(Boolean).join(', ')}>
            <Choices label="Status" options={optionsFrom(MILESTONE_STATUSES, WORK_STATUS_LABELS)} value={[milestone.status]} onChange={([status]) => { if (!busy && status !== milestone.status) void run(setMilestoneStatusAction, { projectId, milestoneId: milestone.id, status }) }} />
          </Entry>
        ))}
      </View>

      <Heading>Coding sessions</Heading>
      <Fold label="Log coding session"><Form fields={codingFields(data)} hidden={here} action={logCodingAction} submit="Log session" run={run} busy={busy} /></Fold>
      <View>
        {coding.map((session) => (
          <Entry key={session.id} title={session.notes || 'Coding session'} detail={`${formatMinutes(session.duration_minutes)}, ${moment(session.started_at, timeZone)}`} busy={busy}
            onDelete={() => void run(deleteProfessionalEntryAction, { kind: 'coding', entryId: session.id, returnProject: projectId })} />
        ))}
      </View>

      <Heading>Shipped</Heading>
      <Fold label="Log something you shipped"><Form fields={shippedFields(data)} hidden={here} action={logShippedAction} submit="Log it" run={run} busy={busy} /></Fold>
      <View>
        {shipped.map((item) => (
          <Entry key={item.id} title={item.title} busy={busy} onDelete={() => void run(deleteProfessionalEntryAction, { kind: 'shipped', entryId: item.id, returnProject: projectId })}
            detail={[moment(item.shipped_at, timeZone, { month: 'short', day: 'numeric' }), item.description].filter(Boolean).join(', ')} />
        ))}
      </View>

      <Fold label="Edit project"><Form fields={projectFields(data.today, project)} hidden={{ projectId }} action={updateProjectAction} submit="Save project" run={run} busy={busy} /></Fold>
      <Button plain label="Delete project" disabled={busy} onPress={() => askToDelete(`“${project.name}”`, () => void run(deleteProjectAction, { projectId, confirm: 'delete' }).then((path) => { if (path === '/professional') router.back() }))} />
    </Page>
  )
}
