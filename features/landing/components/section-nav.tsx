'use client'

import { useEffect, useState } from 'react'
import styles from '../landing.module.css'

/** Names the sections of the landing page and marks the one being read. Each `id` is a section on the page. */
export function SectionNav({ sections }: { sections: readonly { id: string; name: string }[] }) {
  const [current, setCurrent] = useState<string | null>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      // The last section that has reached the upper part of the screen. None while the opening is still there.
      const line = window.innerHeight * 0.4
      const reached = sections.filter(({ id }) => {
        const section = document.getElementById(id)
        return section !== null && section.getBoundingClientRect().top <= line
      })
      setCurrent(reached.at(-1)?.id ?? null)
    }
    const schedule = () => { frame ||= requestAnimationFrame(update) }

    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [sections])

  return (
    <nav className={styles.nav} aria-label="Sections">
      {sections.map(({ id, name }) => (
        <a className={styles.navLink} href={`#${id}`} key={id} aria-current={current === id ? 'true' : undefined}>{name}</a>
      ))}
    </nav>
  )
}
