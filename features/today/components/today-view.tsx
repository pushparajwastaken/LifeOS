import Link from 'next/link'
import { Check, TriangleAlert } from 'lucide-react'
import { Figures } from '@/components/ui/figures'
import page from '@/components/layout/page.module.css'
import { AddButton } from '@/features/add/components/add-button'
import { completeTaskAction } from '@/features/dashboard/dashboard-actions'
import home from '@/features/dashboard/home.module.css'
import { StartButton } from '@/features/focus/components/start-button'
import { saveHabitCheckInAction } from '@/features/habits/habit-actions'
import { plural } from '@/features/pillars/pillar-domain'
import { SubmitButton } from '@/features/quests/components/submit-button'
import type { Suggestion } from '../suggestion-domain'
import type { TodayHabit, TodayItem, TodayTask } from '../today-domain'
import type { TodayData } from '../today-service'
import { dismissSuggestionAction } from '../welcome-actions'
import s from './today.module.css'

type Notice = { text: string; tone: 'info' | 'error' }

const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00:00Z`))
const keyOf = (item: TodayItem) => (item.kind === 'cards' ? 'cards' : `${item.kind}-${item.id}`)
const titleOf = (item: TodayItem) => (item.kind === 'cards' ? `Revise ${plural(item.count, 'card')}` : item.title)

/** The simpler layout's Home: one thing to do first, then everything else for today in one list. */
export function TodayView({ data, notice, suggestion = null }: { data: TodayData; notice?: Notice; suggestion?: Suggestion | null }) {
  const { first, items, exam, today } = data
  const allTasks = <Link className={home.link} href="/tasks">All to-dos</Link>
  return (
    <div className={home.home}>
      <header className={home.header}>
        <h1>Today</h1>
        <p className={home.meta}>{dayLabel(today, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        {exam ? <p className={home.exam}><Link href="/academic#exams">{exam.title}{' '}<Figures>{exam.countdown}</Figures></Link></p> : null}
      </header>

      {notice ? <p className={notice.tone === 'error' ? page.errorNotice : page.notice} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</p> : null}
      {data.hasLoadError ? <p className={page.errorNotice} role="alert">Some of your records could not be loaded. Refresh the page to try again.</p> : null}

      <section className={home.now} aria-labelledby="first-heading">
        <h2 className={home.nowLabel} id="first-heading">{first ? 'Do this first' : 'To do'}</h2>
        {first ? <FirstThing item={first} today={today} /> : <NothingLeft finished={data.finishedToday} failed={data.hasLoadError} />}
      </section>

      {items.length ? (
        <section className={home.section} aria-labelledby="then-heading">
          <div className={home.sectionHeader}><h2 id="then-heading">{first ? 'Then' : 'Habits today'}</h2>{allTasks}</div>
          <ul className={home.list}>{items.map((item) => <li key={keyOf(item)} className={`${home.row} ${s.row}`}><Row item={item} today={today} /></li>)}</ul>
        </section>
      ) : <p className={home.footer}>{allTasks}</p>}

      {suggestion === 'daily-habit' ? <HabitSuggestion /> : null}
    </div>
  )
}

function HabitSuggestion() {
  return (
    <section className={s.suggestion} aria-labelledby="suggestion-heading">
      <h2 id="suggestion-heading">Want to do something every day?</h2>
      <div className={s.suggestionActions}>
        <AddButton className={s.add} iconSize={18} label="Add a habit" kind="habit" />
        <form action={dismissSuggestionAction}>
          <Hidden fields={{ id: 'daily-habit' satisfies Suggestion }} />
          <SubmitButton variant="ghost" pendingLabel="Saving…">No thanks</SubmitButton>
        </form>
      </div>
    </section>
  )
}

function FirstThing({ item, today }: { item: TodayItem; today: string }) {
  const title = titleOf(item)
  return (
    <>
      <p className={home.nowTitle} data-length={title.length > 90 ? 'long' : title.length > 36 ? 'medium' : undefined}>{title}</p>
      {item.kind === 'task' ? <TaskNote task={item} today={today} className={home.nowMeta} /> : null}
      <div className={home.nowActions}>
        {item.kind === 'task' ? <StartButton taskId={item.id} title={title} size="lg" /> : null}
        {item.kind === 'task' ? <DoneForm action={completeTaskAction} fields={{ taskId: item.id }} title={title} /> : null}
        {item.kind === 'habit' && item.tick ? <DoneForm action={saveHabitCheckInAction} fields={habitFields(item, today)} title={title} /> : null}
        {item.kind === 'habit' && !item.tick ? <Link className={home.link} href={`/habits/${item.id}`}>Open habit</Link> : null}
        {item.kind === 'cards' ? <Link className={home.link} href={`/academic/${item.subjectId}#revision`}>Start revising</Link> : null}
      </div>
    </>
  )
}

function NothingLeft({ finished, failed }: { finished: boolean; failed: boolean }) {
  // After a failed read, an empty list says nothing about what is left.
  if (failed) return <p className={home.nowMeta}>Your list could not be loaded.</p>
  return (
    <>
      <p className={home.nowTitle} data-length="medium">{finished ? 'All done for today.' : 'What do you need to get done?'}</p>
      <div className={home.nowActions}><AddButton className={s.add} iconSize={18} /></div>
    </>
  )
}

function Row({ item, today }: { item: TodayItem; today: string }) {
  if (item.kind === 'cards') {
    return (
      <>
        <span className={s.noTick} aria-hidden="true" />
        <div className={home.rowText}><Link className={home.rowTitle} href={`/academic/${item.subjectId}#revision`}>{titleOf(item)}</Link></div>
      </>
    )
  }
  if (item.kind === 'habit') {
    const done = item.state === 'done'
    return (
      <>
        {item.tick && item.state !== 'skipped'
          ? <TickForm action={saveHabitCheckInAction} fields={habitFields(item, today)} label={done ? `Undo ${item.title}` : `Mark ${item.title} done`} done={done} />
          : <span className={s.noTick} aria-hidden="true" />}
        <div className={home.rowText}>
          <Link className={`${home.rowTitle}${done ? ` ${home.rowTitleDone}` : ''}`} href={`/habits/${item.id}`}>{item.title}</Link>
          <p className={`${home.meta} ${s.note}`}>{done ? 'Done today' : item.state === 'skipped' ? 'Skipped today' : 'Habit'}</p>
        </div>
      </>
    )
  }
  return (
    <>
      <TickForm action={completeTaskAction} fields={{ taskId: item.id }} label={`Mark ${item.title} done`} />
      <div className={home.rowText}>
        <span className={home.rowTitle}>{item.title}</span>
        <TaskNote task={item} today={today} className={`${home.meta} ${s.note}`} />
      </div>
      <StartButton taskId={item.id} title={item.title} size="sm" />
    </>
  )
}

const habitFields = (habit: TodayHabit, today: string) => ({ habitId: habit.id, origin: 'dashboard', logDate: today, mode: habit.state === 'done' ? 'undo' : 'complete' })

type FormProps = { action: (formData: FormData) => Promise<void>; fields: Record<string, string> }
const Hidden = ({ fields }: { fields: FormProps['fields'] }) => Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)

function DoneForm({ action, fields, title }: FormProps & { title: string }) {
  return (
    <form action={action}>
      <Hidden fields={fields} />
      <SubmitButton size="lg" variant="outline" pendingLabel="Saving…" ariaLabel={`Mark done: ${title}`}><Check className="size-5" strokeWidth={3} aria-hidden="true" /> Mark done</SubmitButton>
    </form>
  )
}

function TickForm({ action, fields, label, done = false }: FormProps & { label: string; done?: boolean }) {
  return (
    <form action={action}>
      <Hidden fields={fields} />
      <button className={`${home.check}${done ? ` ${s.ticked}` : ''}`} type="submit" aria-label={label}><Check size={16} strokeWidth={3} aria-hidden="true" /></button>
    </form>
  )
}

function dueLabel(when: string, today: string): string {
  if (when === 'today') return 'Due today'
  return `Due ${dayLabel(when, { weekday: 'short', month: 'short', day: 'numeric', year: when.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' })}`
}

function TaskNote({ task: { when, subject }, today, className }: { task: TodayTask; today: string; className: string }) {
  if (!when && !subject) return null
  return (
    <p className={className}>
      {when === 'overdue' ? <span className={home.metaOverdue}><TriangleAlert size={15} strokeWidth={2.5} aria-hidden="true" />Overdue</span> : null}
      {when && when !== 'overdue' ? <Figures>{dueLabel(when, today)}</Figures> : null}
      {when && subject ? ' · ' : null}
      {subject}
    </p>
  )
}
