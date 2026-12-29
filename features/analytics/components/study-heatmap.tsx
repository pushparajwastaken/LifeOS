'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import s from '../study.module.css'

export type HeatmapDay = { date: string; level: number; label: string; href: string }
/** One column per week; days after today are null. */
export type HeatmapWeek = { start: string; days: Array<HeatmapDay | null> }
export type HeatmapMonth = { key: string; label: string; weeks: number }

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** How many days each key moves. Up and down follow the weekday rows, left and right the week columns. */
const MOVES: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

/**
 * A year of days, one square each. More study is both a stronger tone and a larger square, so it can be read
 * without telling the tones apart. The grid is one tab stop: arrow keys move between days and Enter opens one.
 */
export function StudyHeatmap({ weeks, months, today }: { weeks: HeatmapWeek[]; months: HeatmapMonth[]; today: string }) {
  const days = weeks.flatMap((week) => week.days.filter((day) => day !== null))
  const [active, setActive] = useState(today)
  const [shown, setShown] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  // On a phone the year is wider than the screen: start at the most recent weeks.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [])

  function move(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const index = days.findIndex((day) => day.date === active)
    const target = event.key === 'Home' ? days[0] : event.key === 'End' ? days[days.length - 1] : event.key in MOVES ? days[index + MOVES[event.key]] : null
    if (target === null) return
    event.preventDefault()
    if (target) scroller.current?.querySelector<HTMLElement>(`[data-date="${target.date}"]`)?.focus()
  }

  return (
    <>
      <div className={s.scroller} ref={scroller}>
        <table role="grid" aria-label="Study time per day" className={s.heatmap} onKeyDown={move} onMouseLeave={() => setShown(null)}>
          <thead aria-hidden="true">
            <tr>
              <td />
              {months.map((month) => <td key={month.key} colSpan={month.weeks} className={s.month}>{month.weeks > 2 ? month.label : null}</td>)}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((weekday, row) => (
              <tr key={weekday}>
                <th scope="row">{weekday}</th>
                {weeks.map((week) => {
                  const day = week.days[row]
                  return (
                    <td key={week.start} role="gridcell">
                      {day ? (
                        <Link
                          href={day.href}
                          prefetch={false}
                          className={s.day}
                          data-date={day.date}
                          data-level={day.level}
                          data-today={day.date === today ? 'true' : undefined}
                          tabIndex={day.date === active ? 0 : -1}
                          aria-label={day.label}
                          onFocus={() => { setActive(day.date); setShown(day.label) }}
                          onMouseEnter={() => setShown(day.label)}
                        />
                      ) : null}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.shown} aria-hidden="true">{shown ?? 'Choose a day to see its sessions.'}</p>
    </>
  )
}
