import Link from 'next/link'
import { ChevronDown, ListChecks, Plus, Search, Trash2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Figures } from '@/components/ui/figures'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SubjectField } from '@/features/academic/components/subject-field'
import type { SubjectOption } from '@/features/academic/subject-options'
import { formatDuration } from '@/features/learning/learning-domain'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { PageName } from '@/components/layout/page-name'
import styles from '@/components/layout/page.module.css'
import t from '../tasks.module.css'
import { createTaskPageAction, deleteTaskAction, setTaskStatusAction, updateTaskAction } from '../task-actions'
import {
  DUE_GROUP_LABELS,
  TASK_LIMITS,
  TASK_PILLARS,
  TASK_PILLAR_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_VIEWS,
  TASK_VIEW_LABELS,
  groupOpenTasks,
  tasksHref,
  type TaskFilters,
  type TaskIntent,
  type TaskPillar,
  type TaskPriority,
} from '../task-domain'
import { TASK_REPEATS, TASK_REPEAT_LABELS } from '../task-recurrence'
import type { TaskView, TasksPageData } from '../task-service'
import { AddPanel } from '@/components/ui/add-panel'
import { addPanelOpen } from '@/features/pillars/add-panel-open'
import { StatLine } from '@/components/ui/stat-line'
import { TaskCheckButton } from './task-check-button'

type Props = { data: TasksPageData; subjects: SubjectOption[]; /** The subject a new task starts with. */ newSubjectId?: string; filters: TaskFilters; today: string; timeZone: string; notice?: string }

function TaskFields({ prefix, task, subjects, subjectId, today }: { prefix: string; task?: TaskView; subjects: SubjectOption[]; subjectId?: string | null; today: string }) {
  return (
    <div className={styles.fieldGrid}>
      <Field className={styles.fieldWide}>
        <FieldLabel htmlFor={`${prefix}-title`}>Task</FieldLabel>
        <Input id={`${prefix}-title`} name="title" required maxLength={TASK_LIMITS.title} defaultValue={task?.title ?? ''} placeholder="What needs doing?" />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}-priority`}>Priority</FieldLabel>
        <select id={`${prefix}-priority`} name="priority" className={styles.nativeSelect} defaultValue={task?.priority ?? 'medium'}>
          {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{TASK_PRIORITY_LABELS[priority]}</option>)}
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}-pillar`}>Pillar</FieldLabel>
        <select id={`${prefix}-pillar`} name="pillar" className={styles.nativeSelect} defaultValue={task?.pillar ?? ''}>
          <option value="">None</option>
          {TASK_PILLARS.map((pillar) => <option key={pillar} value={pillar}>{TASK_PILLAR_LABELS[pillar]}</option>)}
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}-date`}>Due date</FieldLabel>
        <Input id={`${prefix}-date`} name="dueDate" type="date" min={task ? undefined : today} defaultValue={task?.dueDate ?? ''} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}-time`}>Due time</FieldLabel>
        <Input id={`${prefix}-time`} name="dueTime" type="time" defaultValue={task?.dueTime && task.dueTime !== '23:59' ? task.dueTime : ''} />
        <FieldDescription>Optional. Without a time, the task is due at the end of the day; without a date, there is no deadline.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}-estimate`}>Estimate (minutes)</FieldLabel>
        <Input id={`${prefix}-estimate`} name="estimatedMinutes" type="number" inputMode="numeric" min={1} max={TASK_LIMITS.maxEstimate} step={1} defaultValue={task?.estimatedMinutes ?? ''} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}-repeat`}>Repeats</FieldLabel>
        <select id={`${prefix}-repeat`} name="repeat" className={styles.nativeSelect} defaultValue={task?.repeat ?? 'none'}>
          {TASK_REPEATS.map((repeat) => <option key={repeat} value={repeat}>{TASK_REPEAT_LABELS[repeat]}</option>)}
        </select>
        <FieldDescription>Completing a repeating task adds the next one.</FieldDescription>
      </Field>
      <SubjectField prefix={prefix} subjects={subjects} value={subjectId} />
      <Field className={styles.fieldWide}>
        <FieldLabel htmlFor={`${prefix}-description`}>Notes</FieldLabel>
        <Textarea id={`${prefix}-description`} name="description" maxLength={TASK_LIMITS.description} defaultValue={task?.description ?? ''} />
      </Field>
    </div>
  )
}

function StatusForm({ task, intent, returnTo, children, className }: { task: TaskView; intent: TaskIntent; returnTo: string; children: React.ReactNode; className?: string }) {
  return (
    <form action={setTaskStatusAction} className={className}>
      <input type="hidden" name="taskId" value={task.id} />
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="returnTo" value={returnTo} />
      {children}
    </form>
  )
}

function dueLabel(task: TaskView, today: string, timeZone: string): string | null {
  if (!task.dueAt || !task.dueDate) return null
  const time = task.dueTime && task.dueTime !== '23:59' ? new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(task.dueAt)) : null
  const day = task.dueDate === today ? 'today' : new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${task.dueDate}T00:00:00Z`))
  return `Due ${day}${time ? ` at ${time}` : ''}`
}

function TaskRow({ task, subjects, today, timeZone, returnTo }: { task: TaskView; subjects: SubjectOption[]; today: string; timeZone: string; returnTo: string }) {
  const open = task.status === 'todo' || task.status === 'in_progress'
  const done = task.status === 'done'
  const meta = [
    task.status !== 'todo' ? TASK_STATUS_LABELS[task.status] : null,
    dueLabel(task, today, timeZone),
    subjects.find((subject) => subject.id === task.subjectId)?.name,
    task.pillar ? TASK_PILLAR_LABELS[task.pillar as TaskPillar] ?? task.pillar : null,
    task.estimatedMinutes ? formatDuration(task.estimatedMinutes) : null,
    task.repeat !== 'none' ? TASK_REPEAT_LABELS[task.repeat] : null,
    done && task.completedAt ? `Completed ${new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(new Date(task.completedAt))}` : null,
  ].filter(Boolean).join(' · ')
  return (
    <li className={t.row} data-done={open ? undefined : 'true'}>
      <StatusForm task={task} intent={open ? 'complete' : 'reopen'} returnTo={returnTo} className={t.status}>
        <TaskCheckButton label={open ? `Mark “${task.title}” done` : `Reopen “${task.title}”`} state={open ? 'open' : done ? 'done' : 'cancelled'} />
      </StatusForm>
      <details>
        <summary className={t.summary}>
          <span className={t.text}>
            <span className={t.title}>{task.title}</span>
            <span className={t.meta}>
              <span className={task.priority === 'high' ? t.high : undefined}>{TASK_PRIORITY_LABELS[task.priority as TaskPriority] ?? task.priority} priority</span>
              {meta ? <Figures>{` · ${meta}`}</Figures> : null}
            </span>
          </span>
          <ChevronDown size={18} strokeWidth={2.5} aria-hidden="true" />
        </summary>
        <div className={t.body}>
          {task.description ? <p className={t.notes}>{task.description}</p> : null}
          {open ? (
            <div className={t.actions}>
              {task.status === 'todo' ? <StatusForm task={task} intent="start" returnTo={returnTo}><SubmitButton variant="outline" size="sm" pendingLabel="Saving…">Start</SubmitButton></StatusForm> : null}
              {task.status === 'in_progress' ? <StatusForm task={task} intent="reopen" returnTo={returnTo}><SubmitButton variant="outline" size="sm" pendingLabel="Saving…">Back to to-do</SubmitButton></StatusForm> : null}
              <StatusForm task={task} intent="cancel" returnTo={returnTo}><SubmitButton variant="outline" size="sm" pendingLabel="Saving…">Cancel task</SubmitButton></StatusForm>
            </div>
          ) : null}
          <form action={updateTaskAction} className={styles.editorForm}>
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <TaskFields prefix={`task-${task.id}`} task={task} subjects={subjects} subjectId={task.subjectId} today={today} />
            <div className={styles.editorFooter}><SubmitButton pendingLabel="Saving…">Save task</SubmitButton></div>
          </form>
          <form action={deleteTaskAction} className={t.delete}>
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <label className={t.confirm}>
              <input type="checkbox" name="confirm" value="delete" required /> Delete permanently (cannot be undone)
            </label>
            <SubmitButton variant="destructive" size="sm" pendingLabel="Deleting…"><Trash2 aria-hidden="true" /> Delete</SubmitButton>
          </form>
        </div>
      </details>
    </li>
  )
}

export function TasksPage({ data, subjects, newSubjectId, filters, today, timeZone, notice }: Props) {
  const message = resolveNotice(notice)
  const returnTo = tasksHref(filters)
  const filtered = Boolean(filters.query || filters.pillar)
  const groups = filters.view === 'open' ? groupOpenTasks(data.tasks, today, new Date()) : [{ id: null, tasks: data.tasks }]
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1><PageName classic="Tasks" /></h1>
          <StatLine parts={[`${data.counts.open} open`, `${data.counts.done} done`]} title={`Due dates use your profile timezone (${timeZone}).`} />
        </div>
      </header>

      {message ? <p className={message.tone === 'error' ? styles.errorNotice : styles.notice} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p> : null}
      {data.hasLoadError ? <p className={styles.errorNotice} role="alert">Some tasks could not be loaded. Refresh to try again; nothing was changed.</p> : null}
      {data.truncated ? <p className={styles.notice} role="status">Showing the first {TASK_LIMITS.listCap} matches. Search or filter to narrow the list.</p> : null}

      <section id="add-task" aria-labelledby="add-task-title">
        <AddPanel label="Add task" summaryId="add-task-title" open={addPanelOpen(message) || Boolean(newSubjectId)} primary>
          <form action={createTaskPageAction} className={styles.editorForm}>
            <input type="hidden" name="returnTo" value={returnTo} />
            <TaskFields prefix="new-task" subjects={subjects} subjectId={newSubjectId} today={today} />
            <div className={styles.editorFooter}><SubmitButton pendingLabel="Adding…"><Plus aria-hidden="true" /> Add task</SubmitButton></div>
          </form>
        </AddPanel>
      </section>

      <section className={t.groups} aria-labelledby="tasks-title">
        <h2 id="tasks-title" className="sr-only">Your tasks</h2>
        <div className={t.controls}>
          <nav className={styles.filterTabs} aria-label="Filter by status">
            {TASK_VIEWS.map((view) => (
              <Link key={view} href={tasksHref(filters, { view })} className={styles.filterTab} aria-current={filters.view === view ? 'page' : undefined}>{TASK_VIEW_LABELS[view]}</Link>
            ))}
          </nav>
          <form method="get" action="/tasks" className={t.search} role="search">
            {filters.view !== 'open' ? <input type="hidden" name="view" value={filters.view} /> : null}
            <label className="sr-only" htmlFor="task-search">Search tasks</label>
            <Input id="task-search" name="q" defaultValue={filters.query ?? ''} maxLength={100} placeholder="Search task titles" />
            <label className="sr-only" htmlFor="task-pillar-filter">Pillar</label>
            <select id="task-pillar-filter" name="pillar" className={styles.nativeSelect} defaultValue={filters.pillar ?? ''}>
              <option value="">All pillars</option>
              {TASK_PILLARS.map((pillar) => <option key={pillar} value={pillar}>{TASK_PILLAR_LABELS[pillar]}</option>)}
            </select>
            <Button type="submit" variant="outline"><Search aria-hidden="true" /> Apply</Button>
            {filtered ? <Link href={tasksHref(filters, { query: null, pillar: null })} className={styles.subtleLink}>Clear</Link> : null}
          </form>
        </div>

        {data.tasks.length > 0 ? groups.map((group) => (
          <div key={group.id ?? 'all'}>
            {group.id ? (
              <h3 className={t.groupTitle} data-tone={group.id === 'overdue' ? 'danger' : undefined}>
                {group.id === 'overdue' ? <TriangleAlert size={20} strokeWidth={2.5} aria-hidden="true" /> : null}
                {DUE_GROUP_LABELS[group.id]} <span className={`num ${t.count}`}>{group.tasks.length}</span>
              </h3>
            ) : null}
            <ul className={t.list}>
              {group.tasks.map((task) => <TaskRow key={task.id} task={task} subjects={subjects} today={today} timeZone={timeZone} returnTo={returnTo} />)}
            </ul>
          </div>
        )) : (
          <Empty className={styles.emptyState}>
            <EmptyHeader>
              <EmptyMedia variant="icon"><ListChecks aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>{filtered ? 'No tasks match these filters' : filters.view === 'open' ? 'Nothing open right now' : `No ${TASK_VIEW_LABELS[filters.view].toLowerCase()} tasks`}</EmptyTitle>
              <EmptyDescription>{filtered ? 'Try clearing the search or pillar filter.' : filters.view === 'open' ? 'Add a task above when something needs doing.' : 'Tasks appear here as you complete or cancel them.'}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>
    </div>
  )
}
