import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { KIND_LABELS, describeDay, shiftMonth, summarizeDays } from '@/features/calendar/calendar-view-domain'
import { formatDateKey } from '@/features/habits/habit-domain'
import { formatDuration } from '@/features/learning/learning-domain'
import { moment } from '../data/clock'
import { appPath, itemsOn, loadMonth, shownDay } from '../data/insights'
import { Body, Button, Heading, Notice } from '../ui/controls'
import { Entry } from '../ui/entry'
import { Page } from '../ui/page'
import { usePalette } from '../ui/theme'
import { useSection } from '../ui/use-section'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function Calendar() {
  const router = useRouter()
  const colors = usePalette()
  const [month, setMonth] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const load = useCallback((client: SupabaseClient, userId: string) => loadMonth(client, userId, month), [month])
  const section = useSection(load)
  const { data } = section
  if (!data) return <Page title="Calendar" section={section}>{null}</Page>

  const { today, timeZone, grid } = data
  const chosen = shownDay(day, data.month, today)
  const summaries = summarizeDays(data.items)
  const items = itemsOn(data.items, chosen)
  const move = (by: number) => { setMonth(shiftMonth(data.month, by)); setDay(null) }
  return (
    <Page title="Calendar" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some records could not be read." /> : null}
      {data.truncated ? <Notice text="This month has a lot of records. Some may be missing." /> : null}
      <Heading>{formatDateKey(`${data.month}-01`, { month: 'long', year: 'numeric' })}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button plain label="Previous" hint="month" onPress={() => move(-1)} />
        <Button plain label="Next" hint="month" onPress={() => move(1)} />
        {today.startsWith(data.month) ? null : <Button plain label="This month" onPress={() => { setMonth(null); setDay(null) }} />}
      </View>
      <View>
        <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants">
          {WEEKDAYS.map((name) => <Text key={name} style={{ flex: 1, textAlign: 'center', color: colors.muted, fontSize: 13 }} numberOfLines={1}>{name}</Text>)}
        </View>
        {Array.from({ length: 6 }, (_, week) => (
          <View key={week} style={{ flexDirection: 'row' }}>
            {grid.slice(week * 7, week * 7 + 7).map((date) => {
              const summary = summaries.get(date)
              const selected = date === chosen
              const ink = selected ? colors.onPrimary : date.startsWith(data.month) ? colors.text : colors.muted
              return (
                <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setDay(date)}
                  accessibilityLabel={`${formatDateKey(date, { weekday: 'long', month: 'long', day: 'numeric' })}${date === today ? ', today' : ''}: ${describeDay(summary)}`}
                  style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: date === today ? 2 : 1, borderRadius: 4, borderColor: date === today ? colors.text : colors.rule, backgroundColor: selected ? colors.primary : colors.card }}>
                  <Text style={{ color: ink, fontSize: 16, fontWeight: selected || date === today ? '700' : '400' }}>{Number(date.slice(8))}</Text>
                  <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                    {summary && summary.due + summary.deadlines > 0 ? <View style={{ width: 6, height: 6, backgroundColor: ink }} /> : null}
                    {summary && summary.done + summary.learningMinutes + summary.training + summary.rest > 0 ? <View style={{ width: 6, height: 6, borderWidth: 1, borderRadius: 3, borderColor: ink }} /> : null}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ))}
      </View>
      <Body muted>Square: something is due. Circle: something was logged.</Body>
      <Heading>{`${formatDateKey(chosen, { weekday: 'long', month: 'long', day: 'numeric' })}${chosen === today ? ' (today)' : ''}`}</Heading>
      {items.length === 0 ? <Body muted>Nothing recorded for this day.</Body> : null}
      <View>
        {items.map((item, index) => (
          <Entry key={`${item.kind}-${index}`} title={item.title} onPress={item.href ? () => router.push(appPath(item.href!) as '/more') : undefined}
            detail={[KIND_LABELS[item.kind], item.at ? moment(item.at, timeZone, { hour: 'numeric', minute: '2-digit' }) : null, item.minutes ? formatDuration(item.minutes) : null].filter(Boolean).join(', ')} />
        ))}
      </View>
    </Page>
  )
}
