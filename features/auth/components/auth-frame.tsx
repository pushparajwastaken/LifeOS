import Link from 'next/link'
import type { ReactNode } from 'react'
import { Logo } from '@/components/layout/logo'
import styles from '../auth.module.css'

const PAGES = ['Tasks', 'Habits', 'Planner', 'Goals', 'Notes']

/** The frame every signed-out page shares: the name and what is inside on one side, one form on the other. */
export function AuthFrame({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className={styles.layout}>
      <aside className={styles.slab} aria-label="About LifeOS">
        <p className={styles.brand}><Link href="/"><Logo /></Link></p>
        <ul className={styles.pages}>
          {PAGES.map((page) => <li key={page}>{page}</li>)}
        </ul>
        <p className={styles.slabNote}>One private place for all of it.</p>
      </aside>
      <main className={styles.main}>
        <div className={styles.card}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.intro}>{intro}</p>
          {children}
        </div>
      </main>
    </div>
  )
}
