import Link from 'next/link'
import styles from '@/components/layout/page.module.css'
import { AddPanel } from '@/components/ui/add-panel'
import { formatDuration, utcToZonedParts } from '@/features/learning/learning-domain'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { tasksHref } from '@/features/tasks/task-domain'
import { addBlockAction, deleteBlockAction, restoreBlockDayAction, skipBlockDayAction, updateBlockAction } from '../block-actions'
import { BLOCK_LIMITS, dayWindow, hourMarks, layoutDay, occursOn, repeatSummary, timelineHref, visibleRange, type Placed, type PlanBlock } from '../timeline-domain'
import type { TimelineData, TimelineItem } from '../timeline-service'
import timeline from '../timeline.module.css'
import { BlockForm, FocusHeading } from './block-form'
import { NowLine } from './now-line'
import { PlannerHeader, dayLabel } from './planner-header'

/** `adding` opens the new block's form, for someone who came here to plan one. */
type Props = { data: TimelineData; today: string; timeZone: string; nowMs: number; notice?: string; adding?: boolean }

const KIND: Record<TimelineItem['kind'], string> = { block: 'Planned', task: 'Task', session: 'Learned' }
/** Below this drawn length there is room for one line only. */
const ONE_LINE_MINUTES = 50

const css = (values: Record<`--${string}`, number>) => values as React.CSSProperties

function itemHref(item: TimelineItem, today: string): string {
  if (item.block && item.date) return timelineHref(item.date, today, item.block.id)
  if (item.kind === 'session') return '/learning'
  return tasksHref({ view: item.done ? 'done' : 'open', pillar: null, query: item.title })
}

function TimelineEntry({ placed, from, today, clock, current }: { placed: Placed<TimelineItem>; from: number; today: string; clock: Intl.DateTimeFormat; current: boolean }) {
  const { item, startsBefore, endsAfter } = placed
  const start = clock.format(new Date(item.startMs))
  const time = item.minutes === null ? start : `${start} to ${clock.format(new Date(item.endMs))}`
  const edges = [startsBefore ? 'started the day before' : null, endsAfter ? 'ends the next day' : null]
  const kind = item.kind === 'task' && item.done ? 'Task, done' : KIND[item.kind]
  const facts = [time, ...edges, kind, ...item.details, item.block ? repeatSummary(item.block.repeatDays, item.block.repeatUntil) : null].filter(Boolean)
  return (
    <li className={timeline.entry} style={css({ '--top': placed.top - from, '--height': placed.height, '--lane': placed.lane, '--lanes': placed.lanes })}>
      <Link href={itemHref(item, today)} className={timeline.card} data-kind={item.kind} data-line={placed.height < ONE_LINE_MINUTES ? 'one' : undefined} aria-current={current ? 'true' : undefined} title={item.title}>
        {item.block ? <span className="sr-only">Edit </span> : null}
        <span className={timeline.title}>{item.title}</span>{' '}
        <span className={timeline.facts}>{facts.join(' · ')}</span>
      </Link>
    </li>
  )
}

function EditBlock({ block, data, today }: { block: PlanBlock; data: TimelineData; today: string }) {
  const { date } = data
  const series = block.repeatDays !== null
  const day = dayLabel(date)
  const full = block.skippedDates.length >= BLOCK_LIMITS.skippedDates
  return (
    <section className={styles.panel} aria-labelledby="edit-block-heading">
      <div className={styles.sectionHeader}>
        <FocusHeading id="edit-block-heading">{series ? 'Edit repeating block' : 'Edit block'}</FocusHeading>
        <Link href={timelineHref(date, today)} className={styles.subtleLink}>Close without saving</Link>
      </div>
      {series ? (
        <p className={`${styles.mutedNote} ${timeline.scope}`}>
          <strong>{repeatSummary(block.repeatDays, block.repeatUntil)}.</strong> Changes here apply to every day of the series. To change only {day}, skip that day below and add a separate block.
        </p>
      ) : null}
      <BlockForm action={updateBlockAction} date={date} time={block.time} today={today} subjects={data.subjects} tasks={data.tasks} block={block} />

      {series && occursOn(block, date) ? (
        <div className={timeline.remove}>
          <h3 className={styles.subheading}>Skip one day</h3>
          {full ? <p className={styles.mutedNote}>This series already has {BLOCK_LIMITS.skippedDates} skipped days, the most it can hold.</p> : (
            <form action={skipBlockDayAction} className={styles.confirmRow}>
              <input type="hidden" name="blockId" value={block.id} />
              <input type="hidden" name="date" value={date} />
              <SubmitButton variant="outline" size="sm" pendingLabel="Skipping…">Skip {day} only</SubmitButton>
              <span className={styles.mutedNote}>The other days stay as they are.</span>
            </form>
          )}
        </div>
      ) : null}

      <div className={timeline.remove}>
        <h3 className={styles.subheading}>{series ? 'Delete the whole series' : 'Delete this block'}</h3>
        {series ? <p className={styles.mutedNote}>To stop the series but keep its earlier days, set “Repeat until” instead.</p> : null}
        <form action={deleteBlockAction} className={styles.confirmRow}>
          <input type="hidden" name="blockId" value={block.id} />
          <input type="hidden" name="viewDate" value={date} />
          <label className={styles.checkLabel}><input type="checkbox" name="confirm" value="delete" required /> {series ? 'Delete every day of this series, past and future' : 'Delete this block (cannot be undone)'}</label>
          <SubmitButton variant="destructive" size="sm" pendingLabel="Deleting…">{series ? 'Delete whole series' : 'Delete block'}</SubmitButton>
        </form>
      </div>
    </section>
  )
}

export function DayTimeline({ data, today, timeZone, nowMs, notice, adding = false }: Props) {
  const message = resolveNotice(notice)
  const { date, editing } = data
  const day = dayWindow(date, timeZone)
  const hours = (day.endMs - day.startMs) / 3_600_000
  const placed = layoutDay(data.items, day)
  const isToday = date === today
  const { from, to } = visibleRange(placed, day, isToday ? nowMs : null)
  const marks = hourMarks(day, timeZone).filter((mark) => mark.minute >= from && mark.minute < to)
  const lanes = Math.max(1, ...placed.map((entry) => entry.lanes))
  const clock = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })

  // Totals count an item on the day it starts, like the list does.
  const startingToday = data.items.filter((item) => item.startMs >= day.startMs)
  const blocks = startingToday.filter((item) => item.kind === 'block')
  const minutes = (items: TimelineItem[]) => items.reduce((sum, item) => sum + (item.minutes ?? 0), 0)
  const learned = minutes(startingToday.filter((item) => item.kind === 'session'))

  return (
    <div className={styles.page}>
      <PlannerHeader date={date} today={today} view="timeline">
        {blocks.length} {blocks.length === 1 ? 'block' : 'blocks'} planned
        {blocks.length ? ` · ${formatDuration(minutes(blocks))}` : ''}
        {learned ? ` · ${formatDuration(learned)} learning` : ''}
      </PlannerHeader>

      {message ? <p className={message.tone === 'error' ? styles.errorNotice : styles.notice} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p> : null}
      {data.hasLoadError ? <p className={styles.errorNotice} role="alert">Part of this day could not be loaded. Refresh to try again; nothing was changed.</p> : null}
      {data.editingMissing ? <p className={styles.errorNotice} role="alert">That block could not be found. It may have been deleted.</p> : null}

      {editing
        ? <EditBlock key={editing.id} block={editing} data={data} today={today} />
        : (
          <AddPanel label="Add block" primary open={adding}>
            <BlockForm key={date} action={addBlockAction} date={date} time={isToday ? utcToZonedParts(new Date(nowMs).toISOString(), timeZone).time : '09:00'} today={today} subjects={data.subjects} tasks={data.tasks} />
          </AddPanel>
        )}

      <section className={styles.panel} aria-labelledby="timeline-heading">
        <div className={styles.sectionHeader}><h2 id="timeline-heading">{isToday ? 'Today by the hour' : 'This day by the hour'}</h2></div>
        {hours !== 24 ? <p className={`${styles.mutedNote} ${timeline.scope}`}>The clocks change on this day, so it has {hours} hours.</p> : null}
        {placed.length === 0 ? <p className={`${styles.mutedNote} ${timeline.scope}`}>Nothing here yet. Planned blocks, tasks with a time and learning sessions appear on this timeline.</p> : null}
        <div className={timeline.scroller}>
          <div className={timeline.canvas} style={css({ '--length': to - from, '--lanes': lanes })}>
            <div aria-hidden="true">
              {marks.map((mark) => <div key={mark.minute} className={timeline.hour} style={css({ '--top': mark.minute - from })}><span>{clock.format(new Date(day.startMs + mark.minute * 60_000))}</span></div>)}
            </div>
            {isToday ? <NowLine nowMs={nowMs} dayStartMs={day.startMs} from={from} to={to} timeZone={timeZone} /> : null}
            <ol className={timeline.entries}>
              {placed.map((entry) => <TimelineEntry key={entry.item.key} placed={entry} from={from} today={today} clock={clock} current={editing !== null && entry.item.block?.id === editing.id && entry.item.date === date} />)}
            </ol>
          </div>
        </div>
      </section>

      {data.skipped.length > 0 ? (
        <section className={styles.panel} aria-labelledby="skipped-heading">
          <div className={styles.sectionHeader}><h2 id="skipped-heading">Skipped this day</h2></div>
          <ul className={styles.itemList}>
            {data.skipped.map((block) => (
              <li key={block.id} className={styles.checkItem}>
                <span className={styles.itemTitle}>{block.title}<span className={styles.itemMeta}>{repeatSummary(block.repeatDays, block.repeatUntil)}</span></span>
                <form action={restoreBlockDayAction}>
                  <input type="hidden" name="blockId" value={block.id} />
                  <input type="hidden" name="date" value={date} />
                  <SubmitButton variant="outline" size="sm" pendingLabel="Putting back…" ariaLabel={`Put back “${block.title}” on this day`}>Put back</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
