import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PageName } from '@/components/layout/page-name'
import styles from '@/components/layout/page.module.css'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import a from '../analytics.module.css'
import s from '../study.module.css'
import { APPROXIMATION_NOTES, addDays, formatMinutes } from '../analytics-domain'
import {
  STUDY_VIEWS,
  USUAL_MIN_DAYS,
  formatClock,
  heatLevel,
  heatmapSteps,
  minutesByDay,
  monthlyTotals,
  periodDays,
  shiftPeriod,
  type StudyView,
  type WeekPace,
} from '../study-domain'
import type { StudyInsightsData } from '../study-service'
import { StudyHeatmap, type HeatmapMonth, type HeatmapWeek } from './study-heatmap'
import { WeeklyBars } from './weekly-bars'

const VIEW_LABELS: Record<StudyView, string> = { day: 'Day', week: 'Week', month: 'Month' }
const CURRENT_LABELS: Record<StudyView, string> = { day: 'Today', week: 'This week', month: 'This month' }

function dateText(key: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00:00Z`))
}

const fullDate = (key: string) => dateText(key, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const shortDate = (key: string) => dateText(key, { weekday: 'short', month: 'short', day: 'numeric' })
const monthName = (key: string) => dateText(key, { month: 'long', year: 'numeric' })
const timeText = (minutes: number) => (minutes > 0 ? formatMinutes(minutes) : 'No study logged')
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function studyHref(view: StudyView, date: string): string {
  return `/analytics/study?${new URLSearchParams({ view, date })}#period`
}

function periodTitle({ view, period }: StudyInsightsData): string {
  if (view === 'day') return fullDate(period.start)
  if (view === 'month') return monthName(period.start)
  return `${dateText(period.start, { month: 'short', day: 'numeric' })} to ${dateText(period.end, { month: 'short', day: 'numeric', year: 'numeric' })}`
}

function YearSection({ data }: { data: StudyInsightsData }) {
  const steps = heatmapSteps([...data.byDay.values()])
  const weeks: HeatmapWeek[] = data.heatmapWeeks.map((start) => ({
    start,
    days: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index)
      if (date > data.today) return null
      const minutes = data.byDay.get(date) ?? 0
      return { date, level: heatLevel(minutes, steps), label: `${fullDate(date)}: ${timeText(minutes)}`, href: studyHref('day', date) }
    }),
  }))
  // A week belongs to the month of its Monday.
  const months: HeatmapMonth[] = []
  for (const { start } of weeks) {
    const key = start.slice(0, 7)
    const last = months[months.length - 1]
    if (last?.key === key) last.weeks += 1
    else months.push({ key, label: dateText(start, { month: 'short' }), weeks: 1 })
  }
  const legend = ['None', `Up to ${formatMinutes(steps[0])}`, `Up to ${formatMinutes(steps[1])}`, `Up to ${formatMinutes(steps[2])}`, `Over ${formatMinutes(steps[2])}`]
  return (
    <section className={styles.panel} aria-labelledby="year-heading">
      <div className={styles.sectionHeader}><h2 id="year-heading">Last 12 months</h2></div>
      {!data.hasRecentStudy ? (
        <p className={styles.mutedNote}>No learning sessions in the last 12 months. <Link href="/learning" className={styles.subtleLink}>Log a learning session</Link></p>
      ) : (
        <>
          <p className={styles.mutedNote}>Studied on {plural(data.byDay.size, 'day')}. One square is one day; a larger, stronger square means more time.</p>
          <StudyHeatmap weeks={weeks} months={months} today={data.today} />
          <ul className={s.legend} aria-label="What the squares mean">
            {legend.map((label, level) => <li key={label}><span className={s.key} data-level={level} aria-hidden="true" />{label}</li>)}
          </ul>
          <details className={s.fold}>
            <summary>Show the months as a table</summary>
            <table className={s.table}>
              <caption className="sr-only">Study time per month</caption>
              <thead><tr><th scope="col">Month</th><th scope="col">Time</th><th scope="col">Days studied</th></tr></thead>
              <tbody>
                {monthlyTotals(data.byDay, data.heatmapWeeks[0], data.today).map((item) => (
                  <tr key={item.month}>
                    <th scope="row"><Link href={studyHref('month', `${item.month}-01`)} prefetch={false}>{monthName(`${item.month}-01`)}</Link></th>
                    <td>{timeText(item.minutes)}</td>
                    <td>{item.days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={a.footnote}>The first month may be partial: the squares start on {fullDate(data.heatmapWeeks[0])}.</p>
          </details>
        </>
      )}
    </section>
  )
}

function DaySessions({ data }: { data: StudyInsightsData }) {
  return (
    <>
      <h3 className={a.zoneTitle}>Sessions</h3>
      <ul className={styles.itemList}>
        {data.entries.map((entry) => {
          const subject = entry.subjectId ? data.subjectNames.get(entry.subjectId) ?? 'Unnamed subject' : null
          const title = entry.topic ?? subject ?? 'Learning session'
          return (
            <li key={entry.id} className={styles.linkRow}>
              <span className={styles.itemTitle}>
                {title}
                <span className={styles.itemMeta}>{formatClock(entry.start)} to {formatClock(entry.end)}{subject === title ? '' : ` · ${subject ?? 'No subject'}`}</span>
              </span>
              <span className={s.barValue}>{formatMinutes(entry.minutes)}</span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function PeriodDays({ data }: { data: StudyInsightsData }) {
  const byDay = minutesByDay(data.entries)
  const days = periodDays(data.period)
  const [longest, longestMinutes] = [...byDay].reduce((best, next) => (next[1] > best[1] ? next : best))
  return (
    <>
      <p className={styles.mutedNote}>Studied on {plural(byDay.size, 'day')}. The most in one day was {formatMinutes(longestMinutes)}, on {shortDate(longest)}.</p>
      <h3 className={a.zoneTitle}>By day</h3>
      <WeeklyBars
        labels={days.map((day) => (data.view === 'week' ? dateText(day, { weekday: 'short' }) : String(Number(day.slice(8)))))}
        values={days.map((day) => (day > data.today ? null : byDay.get(day) ?? 0))}
        unit="minutes"
        metricLabel="Study time"
      />
      <details className={s.fold}>
        <summary>Show the days as a table</summary>
        <table className={s.table}>
          <caption className="sr-only">Study time per day, {periodTitle(data)}</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Time</th></tr></thead>
          <tbody>
            {days.filter((day) => day <= data.today).map((day) => (
              <tr key={day}>
                <th scope="row"><Link href={studyHref('day', day)} prefetch={false}>{shortDate(day)}</Link></th>
                <td>{timeText(byDay.get(day) ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

function Bar({ name, value, share }: { name: string; value: string; share: number }) {
  return (
    <li>
      <div className={s.barText}><span className={s.barName}>{name}</span><span className={s.barValue}>{value}</span></div>
      <div className={s.track} aria-hidden="true"><div className={s.fill} style={{ width: `${share * 100}%` }} /></div>
    </li>
  )
}

function shareText(share: number): string {
  return share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`
}

function PeriodSection({ data }: { data: StudyInsightsData }) {
  const { view, date, today, period } = data
  const isCurrent = today >= period.start && today <= period.end
  const noSubjects = data.entries.every((entry) => entry.subjectId === null)
  return (
    <section id="period" className={`${styles.panel} ${s.period}`} aria-labelledby="period-heading">
      <div className={s.controls}>
        <nav className={styles.filterTabs} aria-label="Length of time">
          {STUDY_VIEWS.map((item) => <Link key={item} href={studyHref(item, date)} className={styles.filterTab} aria-current={item === view ? 'page' : undefined}>{VIEW_LABELS[item]}</Link>)}
        </nav>
        <form action="/analytics/study#period" className={s.dateForm}>
          <input type="hidden" name="view" value={view} />
          <label htmlFor="study-date">Go to date</label>
          <Input key={date} id="study-date" type="date" name="date" defaultValue={date} min="2000-01-01" max={today} required />
          <Button type="submit" variant="outline">Show</Button>
        </form>
      </div>
      <div className={styles.sectionHeader}>
        <h2 id="period-heading">{periodTitle(data)}</h2>
      </div>
      <p className={s.total}>{timeText(data.periodMinutes)}</p>
      <nav className={s.steps} aria-label={`Change ${view}`}>
        <Link href={studyHref(view, shiftPeriod(view, date, -1))} className={styles.subtleLink}><ChevronLeft size={16} aria-hidden="true" /> Previous {view}</Link>
        {isCurrent ? null : (
          <>
            <Link href={studyHref(view, shiftPeriod(view, date, 1))} className={styles.subtleLink}>Next {view} <ChevronRight size={16} aria-hidden="true" /></Link>
            <Link href={studyHref(view, today)} className={styles.subtleLink}>{CURRENT_LABELS[view]}</Link>
          </>
        )}
      </nav>
      {data.entries.length > 0 ? (
        <>
          {view === 'day' ? <DaySessions data={data} /> : <PeriodDays data={data} />}
          <h3 className={a.zoneTitle}>By subject</h3>
          {noSubjects ? <p className={styles.mutedNote}>None of these sessions has a subject yet. You can choose one when you add or edit a session in the <Link href="/learning" className={styles.subtleLink}>Learning log</Link>.</p> : null}
          <ul className={s.bars}>
            {data.subjects.map((subject) => {
              const share = subject.minutes / data.periodMinutes
              return <Bar key={subject.key} name={subject.name} value={`${formatMinutes(subject.minutes)}, ${shareText(share)}`} share={share} />
            })}
          </ul>
        </>
      ) : null}
    </section>
  )
}

function paceText({ thisWeek, lastWeekByNow }: WeekPace): string {
  if (thisWeek === 0 && lastWeekByNow === 0) return 'Nothing was logged by this point in either week.'
  const difference = thisWeek - lastWeekByNow
  if (difference === 0) return 'The same as last week at this point.'
  return `${formatMinutes(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than last week at this point.`
}

function PaceSection({ pace }: { pace: WeekPace }) {
  const longest = Math.max(pace.thisWeek, pace.lastWeekByNow, 1)
  return (
    <section className={styles.panel} aria-labelledby="pace-heading">
      <div className={styles.sectionHeader}><h2 id="pace-heading">This week and last week</h2></div>
      <p className={styles.mutedNote}>{paceText(pace)}</p>
      <ul className={s.bars}>
        <Bar name="This week so far" value={formatMinutes(pace.thisWeek)} share={pace.thisWeek / longest} />
        <Bar name="Last week, up to the same day and time" value={formatMinutes(pace.lastWeekByNow)} share={pace.lastWeekByNow / longest} />
      </ul>
      <p className={a.footnote}>All of last week: {timeText(pace.lastWeekTotal)}.</p>
    </section>
  )
}

function UsualSection({ usual }: { usual: StudyInsightsData['usual'] }) {
  return (
    <section className={styles.panel} aria-labelledby="usual-heading">
      <div className={styles.sectionHeader}><h2 id="usual-heading">Usual start and finish</h2></div>
      {usual ? (
        <>
          <dl className={s.times}>
            <div><dt>First session starts around</dt><dd>{formatClock(usual.start)}</dd></div>
            <div><dt>Last session ends around</dt><dd>{formatClock(usual.finish)}</dd></div>
          </dl>
          <p className={styles.mutedNote}>The middle values of the {usual.days} days you studied in the last 12 weeks. About half of those days started earlier and half later.</p>
        </>
      ) : <p className={styles.mutedNote}>This appears once you have studied on {USUAL_MIN_DAYS} different days within 12 weeks.</p>}
    </section>
  )
}

export function StudyInsights({ data }: { data: StudyInsightsData }) {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <Link href="/analytics" className={styles.subtleLink}><ChevronLeft size={16} aria-hidden="true" /> <PageName classic="Analytics" /></Link>
          <h1>Study insights</h1>
          <p className={styles.heroCopy}>When and how long you studied, from your learning log.</p>
          <p className={styles.itemMeta}>Weeks run Monday to Sunday, {data.timeZone.replaceAll('_', ' ')} time. A session across midnight counts on the day it started.</p>
        </div>
      </header>
      {data.subjectsFailed ? <p className={styles.errorNotice} role="alert">Subject names could not be loaded. The times are complete. Refresh to try again.</p> : null}
      {data.truncated ? <p className={styles.notice} role="status">You have a lot of sessions; the oldest ones are not counted here.</p> : null}
      <YearSection data={data} />
      <PeriodSection data={data} />
      <PaceSection pace={data.pace} />
      <UsualSection usual={data.usual} />
      <p className={styles.mutedNote}>Approximate: {APPROXIMATION_NOTES.editable_timestamp}</p>
    </div>
  )
}
