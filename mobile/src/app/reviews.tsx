import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { formatMinutes } from '@/features/analytics/analytics-domain'
import { saveWeeklyReviewAction } from '@/features/reviews/review-actions'
import { weekRangeLabel } from '@/features/reviews/review-domain'
import { loadReview, reviewFields } from '../data/insights'
import { Body, Button, Heading, LinkRow, Notice } from '../ui/controls'
import { Form } from '../ui/form'
import { Page } from '../ui/page'
import { useSection } from '../ui/use-section'

const short = (text: string) => (text.length > 160 ? `${text.slice(0, 160)}…` : text)

export default function Reviews() {
  const [week, setWeek] = useState<string | null>(null)
  const load = useCallback((client: SupabaseClient, userId: string) => loadReview(client, userId, week), [week])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data) return <Page title="Weekly review" section={section}>{null}</Page>

  const { facts } = data
  const logged: Array<[string, string]> = [
    ['Tasks done', String(facts.tasksDone)], ['Habit check-ins', String(facts.habitCheckIns)], ['Learning', formatMinutes(facts.learningMinutes)], ['Workouts', String(facts.workouts)],
    ['Pages read', String(facts.pagesRead)], ['Shipped', String(facts.shipped)], ['Goal readings', String(facts.goalReadings)],
  ]
  return (
    <Page title="Weekly review" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some of this week could not be read." /> : null}
      <Heading>{weekRangeLabel(data.week)}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button plain label="Previous week" onPress={() => setWeek(data.before)} />
        {data.current ? null : <Button plain label="Next week" onPress={() => setWeek(data.after)} />}
        {data.current ? null : <Button plain label="This week" onPress={() => setWeek(null)} />}
      </View>
      <Heading>What you logged</Heading>
      <Body>{logged.map(([label, value]) => `${label}: ${value}`).join('\n')}</Body>
      <Heading>Reflection</Heading>
      <Form key={data.week} fields={reviewFields(data.review)} hidden={{ week: data.week }} action={saveWeeklyReviewAction} submit="Save review" run={run} busy={busy} />
      {data.history.length ? <Heading>Past reviews</Heading> : null}
      <View>
        {data.history.map((item) => (
          <LinkRow key={item.id} title={weekRangeLabel(item.week_start)} onPress={() => setWeek(item.week_start)}
            detail={item.next_priorities ? `Next: ${short(item.next_priorities)}` : item.wins ? `Wins: ${short(item.wins)}` : 'Saved without notes'} />
        ))}
      </View>
    </Page>
  )
}
