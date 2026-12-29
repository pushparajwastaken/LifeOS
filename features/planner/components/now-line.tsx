'use client'

import { useEffect, useState } from 'react'
import styles from '../timeline.module.css'

type NowLineProps = { nowMs: number; dayStartMs: number; from: number; to: number; timeZone: string }

/** The current time on today's timeline. Starts from the server's time and moves on while the page is open. */
export function NowLine({ nowMs, dayStartMs, from, to, timeZone }: NowLineProps) {
  const [now, setNow] = useState(nowMs)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const minute = (now - dayStartMs) / 60_000
  if (minute < from || minute > to) return null
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(now))
  return (
    <>
      <p className="sr-only">The time now is {time}.</p>
      <div className={styles.now} style={{ '--top': minute - from } as React.CSSProperties} aria-hidden="true"><span>{time}</span></div>
    </>
  )
}
