// Leaderboard domain: periods, filters, reset times and ranking badges. Pure TypeScript (node:test loads it).

/** The first of each list is the default. Both mirror the checks in lifeos_period_start and lifeos_leaderboard. */
export const PERIODS = ['day', 'week', 'month', 'year'] as const
export type Period = (typeof PERIODS)[number]
export const KINDS = ['all', 'study', 'work'] as const
export type Kind = (typeof KINDS)[number]

export const PERIOD_LABELS: Record<Period, string> = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }
export const KIND_LABELS: Record<Kind, string> = { all: 'All', study: 'Study', work: 'Work' }

/** The database returns this many places, plus the caller's own. */
export const BOARD_SIZE = 100
/** The most focus time one day can add. */
export const MAX_DAY_HOURS = 16
/** A percentage of fewer people than this says little, so the place is shown instead. */
export const PERCENT_MIN_PEOPLE = 20

const choice = <T extends string>(options: readonly T[], value: string | string[] | undefined): T => {
  const wanted = Array.isArray(value) ? value[0] : value
  return options.find((option) => option === wanted) ?? options[0]
}

export const parsePeriod = (value: string | string[] | undefined): Period => choice(PERIODS, value)
export const parseKind = (value: string | string[] | undefined): Kind => choice(KINDS, value)

/** The address of a board; the defaults are left out. */
export function boardHref(period: Period, kind: Kind): string {
  const params = new URLSearchParams()
  if (period !== PERIODS[0]) params.set('period', period)
  if (kind !== KINDS[0]) params.set('kind', kind)
  return params.size ? `/leaderboard?${params}` : '/leaderboard'
}

/** When the current period ends: midnight UTC, with weeks starting on Monday. */
export function nextReset(period: Period, now: Date): Date {
  const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()]
  if (period === 'day') return new Date(Date.UTC(year, month, day + 1))
  if (period === 'week') return new Date(Date.UTC(year, month, day + 7 - ((now.getUTCDay() + 6) % 7)))
  if (period === 'month') return new Date(Date.UTC(year, month + 1, 1))
  return new Date(Date.UTC(year + 1, 0, 1))
}

/** The end of the period as a date and time in the user's timezone. The year is named only when it is another one. */
export function resetLabel(period: Period, now: Date, timeZone: string): string {
  const reset = nextReset(period, now)
  const yearOf = (date: Date) => new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(date)
  return new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
    ...(yearOf(reset) === yearOf(now) ? {} : { year: 'numeric' }),
  }).format(reset)
}

export function focusLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} min`
  return `${hours.toLocaleString('en-US')} h${rest ? ` ${rest} min` : ''}`
}

export const peopleLabel = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'person' : 'people'}`

export type RankBadge = { title: string; detail: string }

/**
 * What a profile shows for one period: "#1 this week" for first place, "Top X%" on a board with enough people,
 * otherwise the place. The detail always says that it is about the people on the leaderboard.
 */
export function rankBadge(place: number | null, participants: number, period: Period): RankBadge | null {
  if (place === null) return null
  // Multiplied first: 7 / 100 * 100 is slightly more than 7, and would be rounded up to 8.
  const percent = participants >= PERCENT_MIN_PEOPLE ? `Top ${Math.ceil((place * 100) / participants)}%` : null
  const people = `${peopleLabel(participants)} on the leaderboard`
  if (place === 1) return { title: `#1 ${PERIOD_LABELS[period].toLowerCase()}`, detail: percent ? `${percent} of the ${people}` : `#1 of ${people}` }
  if (percent) return { title: percent, detail: `of the ${people}` }
  return { title: `#${place} of ${participants}`, detail: 'people on the leaderboard' }
}
