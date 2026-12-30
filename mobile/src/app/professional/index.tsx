import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { formatMinutes, plural } from '@/features/pillars/pillar-domain'
import { createProjectAction, deleteProfessionalEntryAction, logCodingAction, logDsaAction, logShippedAction } from '@/features/professional/professional-actions'
import { DSA_OUTCOME_LABELS, PROJECT_STATUSES, PROJECT_STATUS_LABELS, type DsaOutcome } from '@/features/professional/professional-domain'
import { moment } from '../../data/clock'
import { readableDate } from '../../data/form-fields'
import { codingFields, dsaFields, loadProfessional, projectFields, shippedFields } from '../../data/professional'
import { Body, Choices, Heading, Notice, ProgressBar } from '../../ui/controls'
import { Entry, WebLink } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'
import { WeekBars } from '../../ui/week-bars'

export default function Professional() {
  const router = useRouter()
  const section = useSection(loadProfessional)
  const { data, busy, run } = section
  const [status, setStatus] = useState('all')
  if (!data) return <Page title="Professional" section={section}>{null}</Page>

  const { projects, projectName, recentCoding, shipped, dsa, thisWeek, timeZone } = data
  const listed = status === 'all' ? projects : projects.filter((project) => project.status === status)
  const day = (iso: string) => moment(iso, timeZone, { month: 'short', day: 'numeric' })
  const nameOf = (id: string | null) => (id ? projectName.get(id) : null)
  const open = (projectId: string) => router.push({ pathname: '/professional/[projectId]', params: { projectId } })
  const remove = (kind: string, entryId: string) => () => void run(deleteProfessionalEntryAction, { kind, entryId })
  return (
    <Page title="Professional" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some records could not be read." /> : null}
      <Body>{formatMinutes(thisWeek.codingMinutes)} building this week, {thisWeek.shipped} shipped, {plural(projects.filter((project) => project.status === 'active').length, 'active project')}</Body>
      {data.codingSeries.some(Boolean) ? <WeekBars title="Building time" weeks={data.weeks} values={data.codingSeries} format={formatMinutes} /> : null}

      <Heading>Projects</Heading>
      <Fold label="Start project">
        <Form fields={projectFields(data.today)} action={createProjectAction} submit="Create project" run={run} busy={busy} onSaved={(path) => { const id = /^\/professional\/([\w-]+)/.exec(path)?.[1]; if (id) open(id) }} />
      </Fold>
      {projects.length ? <Choices label="Show" options={[{ value: 'all', label: 'All' }, ...PROJECT_STATUSES.map((value) => ({ value, label: PROJECT_STATUS_LABELS[value] }))]} value={[status]} onChange={([next]) => setStatus(next)} /> : null}
      {listed.length === 0 ? <Body muted>{projects.length ? 'No projects with this status.' : 'No projects yet.'}</Body> : null}
      <View>
        {listed.map(({ id, name, progress, due_on: due, status: state }) => (
          <View key={id}>
            <Entry title={name} onPress={() => open(id)}
              detail={[PROJECT_STATUS_LABELS[state], progress.total ? `${progress.done} of ${plural(progress.total, 'task')} done` : 'no tasks yet', progress.blocked ? `${progress.blocked} blocked` : null, due ? `due ${readableDate(due)}` : null].filter(Boolean).join(', ')} />
            {progress.percent === null ? null : <ProgressBar label={`${name} progress`} percent={progress.percent} />}
          </View>
        ))}
      </View>

      <Heading>Coding sessions</Heading>
      <Fold label="Log coding session"><Form fields={codingFields(data, projects)} action={logCodingAction} submit="Log session" run={run} busy={busy} /></Fold>
      <View>
        {recentCoding.map((session) => (
          <Entry key={session.id} title={session.notes || nameOf(session.project_id) || 'Coding session'} busy={busy} onDelete={remove('coding', session.id)}
            detail={[formatMinutes(session.duration_minutes), moment(session.started_at, timeZone), nameOf(session.project_id)].filter(Boolean).join(', ')} />
        ))}
      </View>

      <Heading>Shipped</Heading>
      <Fold label="Log something you shipped"><Form fields={shippedFields(data, projects)} action={logShippedAction} submit="Log it" run={run} busy={busy} /></Fold>
      <View>
        {shipped.map((item) => (
          <Entry key={item.id} title={item.title} busy={busy} onDelete={remove('shipped', item.id)} detail={[day(item.shipped_at), nameOf(item.project_id), item.description].filter(Boolean).join(', ')} />
        ))}
      </View>

      <Heading>Problem practice</Heading>
      <Body muted>{data.dsaTotals.solved} of {data.dsaTotals.total} solved</Body>
      <Fold label="Log a problem"><Form fields={dsaFields(data)} action={logDsaAction} submit="Log problem" run={run} busy={busy} /></Fold>
      <View>
        {dsa.map((item) => (
          <Entry key={item.id} title={item.problem} busy={busy} onDelete={remove('dsa', item.id)}
            detail={[DSA_OUTCOME_LABELS[item.outcome as DsaOutcome] ?? item.outcome, day(item.practiced_at), item.platform, item.difficulty, item.notes].filter(Boolean).join(', ')}>
            {item.url ? <WebLink label="Open problem" url={item.url} /> : null}
          </Entry>
        ))}
      </View>
    </Page>
  )
}
