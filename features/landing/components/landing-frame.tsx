import type { ReactNode } from 'react'
import Link from 'next/link'
import { Bookmark, Download, Lock } from 'lucide-react'
import { Logo } from '@/components/layout/logo'
import { ThemeButton } from '@/components/layout/theme-button'
import { buttonVariants } from '@/components/ui/button'
import styles from '../landing.module.css'
import { SectionNav } from './section-nav'

/** The menu and the headings share these names, so a visitor always knows which section they are in. */
const SECTIONS = [
  { id: 'preview', name: 'Try it' },
  { id: 'features', name: 'Features' },
  { id: 'data', name: 'Your data' },
  { id: 'start', name: 'Get started' },
] as const

const YOUR_DATA = [
  { name: 'Private to you', Icon: Lock },
  { name: 'Download it all', Icon: Download },
  { name: 'Import bookmarks', Icon: Bookmark },
]

/** What both landing pages share. `children` holds the opening and the sections `preview` and `features`. */
export function LandingFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#main-content">Skip to main content</a>
      <header className={styles.header}>
        <div className={`${styles.inner} ${styles.headerRow}`}>
          <p className={styles.brand}><Logo /></p>
          <SectionNav sections={SECTIONS} />
          <div className={styles.headerActions}>
            <ThemeButton />
            <Link className={styles.link} href="/login">Sign in</Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {children}

        <section className={`${styles.section} ${styles.tinted}`} id="data" aria-labelledby="data-title">
          <div className={styles.inner}>
            <h2 id="data-title">Your data</h2>
            <ul className={styles.dataPoints}>
              {YOUR_DATA.map(({ name, Icon }) => (
                <li className={styles.box} key={name}><Icon size={28} aria-hidden="true" />{name}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className={`${styles.section} ${styles.ink} ${styles.start}`} id="start" aria-labelledby="start-title">
          <div className={styles.inner}>
            <h2 id="start-title">Get started</h2>
            <div className={styles.actions}>
              <Link className={buttonVariants({ size: 'lg', className: styles.mainAction })} href="/sign-up">Create account</Link>
              <Link className={styles.link} href="/login">Sign in</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.inner} ${styles.footerRow}`}>
          <p className={styles.footerBrand}><Logo /></p>
          <Link className={styles.link} href="/login">Sign in</Link>
          <Link className={styles.link} href="/sign-up">Create account</Link>
        </div>
      </footer>
    </div>
  )
}
