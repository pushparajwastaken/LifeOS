import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useDeferredValue, useState } from 'react'
import { View } from 'react-native'
import { createTaskPageAction, setTaskStatusAction } from '@/features/tasks/task-actions'
import { TASK_LIMITS, TASK_PILLARS, TASK_PILLAR_LABELS, TASK_VIEWS, TASK_VIEW_LABELS, type TaskPillar, type TaskView } from '@/features/tasks/task-domain'
import { optionsFrom } from '../../data/form-fields'
import { isOpen, loadTasks, taskDetail, taskFields } from '../../data/tasks'
import { Body, Choices, Field, Heading } from '../../ui/controls'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { TaskLine } from '../../ui/task-line'
import { useSection } from '../../ui/use-section'

export default function Tasks() {
  const router = useRouter()
  const [view, setView] = useState<TaskView>('open')
  const [pillar, setPillar] = useState<TaskPillar | null>(null)
  const [search, setSearch] = useState('')
  const query = useDeferredValue(search.trim()) || null
  const load = useCallback((client: SupabaseClient, userId: string) => loadTasks(client, userId, { view, pillar, query }), [view, pillar, query])
  const section = useSection(load)
  const { data, busy, run } = section
  const filtered = Boolean(pillar || query)

  return (
    <Page title="Tasks" section={section}>
      {data ? <Body>{data.counts.open} open, {data.counts.done} done</Body> : null}
      <Fold plain={false} label="Add task"><Form fields={taskFields()} action={createTaskPageAction} submit="Add task" run={run} busy={busy} /></Fold>
      <Choices label="Show" options={optionsFrom(TASK_VIEWS, TASK_VIEW_LABELS)} value={[view]} onChange={([next]) => setView(next as TaskView)} />
      <Fold label={filtered ? 'Search and filter (on)' : 'Search and filter'}>
        <Field label="Search task titles" value={search} onChangeText={setSearch} maxLength={100} autoCorrect={false} />
        <Choices label="Pillar" options={[{ value: '', label: 'All' }, ...optionsFrom(TASK_PILLARS, TASK_PILLAR_LABELS)]} value={[pillar ?? '']} onChange={([next]) => setPillar((next || null) as TaskPillar | null)} />
      </Fold>
      {data?.truncated ? <Body muted>Showing the first {TASK_LIMITS.listCap}. Search or filter to narrow the list.</Body> : null}
      {data?.groups.length === 0 ? <Body muted>{filtered ? 'No tasks match.' : view === 'open' ? 'Nothing open right now.' : 'Nothing here yet.'}</Body> : null}
      {data?.groups.map(({ label, tasks }) => (
        <View key={label ?? 'all'}>
          {label ? <Heading>{`${label} (${tasks.length})`}</Heading> : null}
          {tasks.map((task) => (
            <TaskLine key={task.id} title={task.title} detail={taskDetail(task, data.today, data.timeZone)} checked={!isOpen(task)} busy={busy}
              onCheck={() => void run(setTaskStatusAction, { taskId: task.id, intent: isOpen(task) ? 'complete' : 'reopen' })}
              onOpen={() => router.push({ pathname: '/tasks/[taskId]', params: { taskId: task.id } })} />
          ))}
        </View>
      ))}
    </Page>
  )
}
