import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { PILLAR_LABELS } from '@/features/habits/habit-domain'
import { getHabitManagementData } from '@/features/habits/habit-service'
import { habitNotice, summarizeHabits } from '../../data/habits'
import { Body, Button, Heading, LinkRow, Notice } from '../../ui/controls'
import { HabitCheckIn } from '../../ui/habit-check-in'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

const pillar = (name: string) => PILLAR_LABELS[name as keyof typeof PILLAR_LABELS] ?? 'Personal'

export default function Habits() {
  const router = useRouter()
  const section = useSection(getHabitManagementData, habitNotice)
  const { data, busy, run } = section
  const summary = data ? summarizeHabits(data) : null
  const open = (habitId: string) => router.push({ pathname: '/habits/[habitId]', params: { habitId } })

  return (
    <Page title="Habits" section={section}>
      {data && summary ? (
        <>
          {data.hasLoadError ? <Notice tone="error" text="Some habit records could not be read." /> : null}
          <Body>
            {summary.scheduled.length ? `${summary.doneToday} of ${summary.scheduled.length} done today` : 'Nothing scheduled today'}
            {summary.weekPercentage === null ? '' : `, ${summary.weekPercentage}% this week`}
          </Body>
          {summary.scheduled.map(({ habit, log }) => (
            <View key={habit.id} style={{ gap: 8 }}>
              <LinkRow title={habit.name} detail={pillar(habit.pillar)} onPress={() => open(habit.id)} />
              <HabitCheckIn key={log?.updated_at ?? 'open'} habit={habit} log={log} date={data.today} origin="overview" busy={busy} run={run} />
            </View>
          ))}
          <Button label={summary.active.length ? 'Add another habit' : 'Create your first habit'} onPress={() => router.push('/habits/edit')} />
          {summary.barrier ? <Body>Most recorded barrier: {summary.barrier.label.toLowerCase()} in {summary.barrier.count} reflections. {summary.barrier.suggestion}</Body> : null}
          {summary.struggling.length ? (
            <View>
              <Heading>Habits to look at again</Heading>
              {summary.struggling.map(({ habit, completed, opportunities }) => (
                <LinkRow key={habit.id} title={habit.name} detail={`${completed} of ${opportunities} full targets this week. Consider a smaller cue or routine.`} onPress={() => open(habit.id)} />
              ))}
            </View>
          ) : null}
          {summary.active.length ? (
            <View>
              <Heading>All active habits</Heading>
              {summary.active.map((habit) => <LinkRow key={habit.id} title={habit.name} detail={pillar(habit.pillar)} onPress={() => open(habit.id)} />)}
            </View>
          ) : <Body muted>Start with one small action that feels possible on an ordinary day.</Body>}
          {summary.archived.length ? (
            <View>
              <Heading>Paused and archived habits</Heading>
              {summary.archived.map((habit) => <LinkRow key={habit.id} title={habit.name} detail={pillar(habit.pillar)} onPress={() => open(habit.id)} />)}
            </View>
          ) : null}
        </>
      ) : null}
    </Page>
  )
}
