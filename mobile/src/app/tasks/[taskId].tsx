import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { Alert } from 'react-native'
import { deleteTaskAction, setTaskStatusAction, updateTaskAction } from '@/features/tasks/task-actions'
import type { TaskIntent } from '@/features/tasks/task-domain'
import { isOpen, loadTask, taskDetail, taskFields } from '../../data/tasks'
import { Body, Button, Heading } from '../../ui/controls'
import { Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

export default function TaskPage() {
  const router = useRouter()
  const { taskId } = useLocalSearchParams<{ taskId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadTask(client, userId, taskId), [taskId])
  const section = useSection(load)
  const { data, busy, run } = section
  const task = data?.task
  if (!task) return <Page title="Task" section={section}>{data ? <Body>This task is no longer here.</Body> : null}</Page>

  const move = (intent: TaskIntent) => void run(setTaskStatusAction, { taskId, intent })
  const askToDelete = () => Alert.alert('Delete this task?', `“${task.title}” will be deleted permanently. This cannot be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void run(deleteTaskAction, { taskId, confirm: 'delete' }).then((path) => { if (path) router.back() }) },
  ])

  return (
    <Page title="Task" section={section}>
      <Heading>{task.title}</Heading>
      <Body muted>{taskDetail(task, data.today, data.timeZone) || 'No due date'}</Body>
      {isOpen(task) ? <Button label="Mark done" disabled={busy} onPress={() => move('complete')} /> : <Button label="Reopen task" disabled={busy} onPress={() => move('reopen')} />}
      {task.status === 'todo' ? <Button plain label="Start" disabled={busy} onPress={() => move('start')} /> : null}
      {task.status === 'in_progress' ? <Button plain label="Back to to-do" disabled={busy} onPress={() => move('reopen')} /> : null}
      {isOpen(task) ? <Button plain label="Cancel task" disabled={busy} onPress={() => move('cancel')} /> : null}
      <Heading>Edit</Heading>
      <Form key={task.id} fields={taskFields(task)} hidden={{ taskId }} action={updateTaskAction} submit="Save task" run={run} busy={busy} />
      <Button plain label="Delete task" disabled={busy} onPress={askToDelete} />
    </Page>
  )
}
