import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { APPROXIMATION_NOTES, METRICS, METRIC_GROUP_LABELS, footnoteReasons, formatMinutes } from '@/features/analytics/analytics-domain'
import { getAnalyticsData } from '@/features/analytics/analytics-service'
import { EMPTY_LINKS, comparisonText, metricText, metricTitle } from '../data/insights'
import { Body, Heading, LinkRow, Notice } from '../ui/controls'
import { Fold } from '../ui/form'
import { Page } from '../ui/page'
import { useSection } from '../ui/use-section'
import { WeekBars } from '../ui/week-bars'

export default function Analytics() {
  const router = useRouter()
  const section = useSection(getAnalyticsData)
  const { data } = section
  if (!data) return <Page title="Analytics" section={section}>{null}</Page>

  return (
    <Page title="Analytics" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some figures could not be read and may be incomplete." /> : null}
      {data.truncated ? <Notice text="You have a lot of history. The oldest weeks may be undercounted." /> : null}
      <Body muted>The last 12 weeks, Monday to Sunday. A gap means there was nothing to measure, not zero.</Body>
      {data.groups.map((group) => {
        const empty = EMPTY_LINKS[group.group]
        const reasons = footnoteReasons(group.events.map(({ id }) => id))
        const breakdowns = group.breakdowns?.filter(({ rows }) => rows.length > 0) ?? []
        return (
          <View key={group.group} style={{ gap: 14 }}>
            <Heading>{METRIC_GROUP_LABELS[group.group].title}</Heading>
            {group.hasData ? (
              <>
                <Body>{group.state.map(({ id, value, detail }) => `${METRICS[id].label}: ${metricText(id, value)}${detail ? ` (${detail})` : ''}`).join('\n')}</Body>
                {group.events.map((metric) => {
                  const comparison = comparisonText(metric)
                  return (
                    <View key={metric.id} style={{ gap: 6 }}>
                      <WeekBars title={metricTitle(metric)} weeks={data.weeks} values={metric.series} format={(value) => metricText(metric.id, value)} />
                      {comparison ? <Body muted>{comparison}</Body> : null}
                    </View>
                  )
                })}
                {breakdowns.length ? (
                  <Fold label="Where it went">
                    {breakdowns.map(({ title, unit, rows }) => (
                      <View key={title} style={{ gap: 4 }}>
                        <Heading>{title}</Heading>
                        <Body>{rows.map(({ key, value }) => `${key}: ${unit === 'minutes' ? formatMinutes(value) : value}`).join('\n')}</Body>
                      </View>
                    ))}
                  </Fold>
                ) : null}
                {reasons.length ? <Body muted>* Approximate: {reasons.map((reason) => APPROXIMATION_NOTES[reason]).join(' ')}</Body> : null}
              </>
            ) : <LinkRow title={empty.label} detail="Nothing recorded here yet" onPress={() => router.push(empty.href as '/more')} />}
          </View>
        )
      })}
    </Page>
  )
}
