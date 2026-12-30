import { View } from 'react-native'
import { logSessionAction, purgeSessionAction, restoreSessionAction } from '@/features/learning/learning-actions'
import { formatDuration, restoreDeadline } from '@/features/learning/learning-domain'
import { plural } from '@/features/pillars/pillar-domain'
import { moment } from '../data/clock'
import { readableDate } from '../data/form-fields'
import { loadLearning, sessionFields, sessionTitle } from '../data/learning'
import { Body, Button, Heading, Notice } from '../ui/controls'
import { Entry } from '../ui/entry'
import { Fold, Form } from '../ui/form'
import { Page } from '../ui/page'
import { SessionEntry } from '../ui/session-entry'
import { useSection } from '../ui/use-section'

export default function Learning() {
  const section = useSection(loadLearning)
  const { data, busy, run } = section
  if (!data) return <Page title="Learning log" section={section}>{null}</Page>

  const { week, sessions, deleted, today, timeZone } = data
  const days = [...new Set(sessions.map(({ localDate }) => localDate))]
  return (
    <Page title="Learning log" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some sessions could not be read." /> : null}
      <Body>{formatDuration(week.minutes)} this week, {plural(week.sessions, 'session')}, {week.activeDays} of 7 days</Body>
      <Fold plain={false} label="Log learning session"><Form fields={sessionFields(data)} action={logSessionAction} submit="Log session" run={run} busy={busy} /></Fold>
      {sessions.length === 0 ? <Body muted>No learning sessions yet.</Body> : null}
      {days.map((date) => (
        <View key={date}>
          <Heading>{date === today ? 'Today' : readableDate(date)}</Heading>
          {sessions.filter(({ localDate }) => localDate === date).map((session) => <SessionEntry key={session.id} session={session} context={data} busy={busy} run={run} />)}
        </View>
      ))}
      {deleted.length ? (
        <View style={{ gap: 8 }}>
          <Heading>Recently deleted</Heading>
          {deleted.map((session) => (
            <View key={session.id} style={{ gap: 8 }}>
              <Entry title={sessionTitle(session)} busy={busy} onDelete={() => void run(purgeSessionAction, { sessionId: session.id, confirm: 'purge' })}
                detail={`${formatDuration(session.duration_minutes)}. Can be restored until ${moment(restoreDeadline(session.deleted_at).toISOString(), timeZone, { month: 'short', day: 'numeric' })}`} />
              <Button plain label="Restore" hint={sessionTitle(session)} disabled={busy} onPress={() => void run(restoreSessionAction, { sessionId: session.id })} />
            </View>
          ))}
        </View>
      ) : null}
    </Page>
  )
}
