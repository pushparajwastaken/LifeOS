import Link from 'next/link'
import { ArrowDown, Bookmark, BookOpen, CalendarDays, ClipboardCheck, Download, Dumbbell, ListChecks, Lock, NotebookPen, Repeat, Target } from 'lucide-react'
import { Logo } from '@/components/layout/logo'
import { ThemeButton } from '@/components/layout/theme-button'
import { buttonVariants } from '@/components/ui/button'
import styles from '../landing.module.css'
import { HomePreview } from './home-preview'
import { SectionNav } from './section-nav'

/** The menu and the headings share these names, so a visitor always knows which section they are in. */
const SECTIONS = [
  { id: 'preview', name: 'Try it' },
  { id: 'features', name: 'Features' },
  { id: 'data', name: 'Your data' },
  { id: 'start', name: 'Get started' },
] as const

/** The "five" in the opening line. */
const FIVE_APPS = [
  { name: 'Tasks', Icon: ListChecks },
  { name: 'Habits', Icon: Repeat },
  { name: 'Calendar', Icon: CalendarDays },
  { name: 'Goals', Icon: Target },
  { name: 'Notes', Icon: NotebookPen },
]

const FEATURES = [
  { name: 'Tasks', Icon: ListChecks },
  { name: 'Habits', Icon: Repeat },
  { name: 'Goals', Icon: Target },
  { name: 'Weekly review', Icon: ClipboardCheck },
  { name: 'Calendar', Icon: CalendarDays },
  { name: 'Notes', Icon: NotebookPen },
  { name: 'Books', Icon: BookOpen },
  { name: 'Workouts', Icon: Dumbbell },
]

const YOUR_DATA = [
  { name: 'Private to you', Icon: Lock },
  { name: 'Download it all', Icon: Download },
  { name: 'Import bookmarks', Icon: Bookmark },
]

/** What a signed-out visitor sees at '/'. Few words on purpose, and only what the app does today. */
export function LandingPage() {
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
        <section className={styles.opening}>
          <div className={`${styles.inner} ${styles.openingColumns}`}>
            <div>
              <h1>Plan your whole day in one app</h1>
              <p className={styles.lead}>Stop checking five apps. LifeOS brings them together and shows you what to do now.</p>
              <div className={styles.actions}>
                <Link className={buttonVariants({ size: 'lg', className: styles.mainAction })} href="/sign-up">Create account</Link>
                <a className={styles.link} href="#preview">Try it first</a>
              </div>
            </div>
            <div className={styles.picture} role="img" aria-label="Tasks, habits, calendar, goals and notes go into LifeOS, which shows the one thing to do now.">
              <div className={styles.sources}>
                {FIVE_APPS.map(({ name, Icon }) => <span className={styles.source} key={name}><Icon size={24} />{name}</span>)}
              </div>
              <ArrowDown className={styles.arrow} size={40} strokeWidth={3} />
              <div className={`${styles.ink} ${styles.result}`}>
                <span className={styles.resultBrand}><Logo /></span>
                <span>Do this now</span>
                <span className={styles.resultTask}>Book the dentist</span>
                <span>5 min</span>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.tinted}`} id="preview" aria-labelledby="preview-title">
          <div className={styles.inner}>
            <h2 id="preview-title">Try it</h2>
            <p className={styles.lead}>A sample day. Nothing is saved.</p>
            <HomePreview />
          </div>
        </section>

        <section className={`${styles.section} ${styles.white}`} id="features" aria-labelledby="features-title">
          <div className={styles.inner}>
            <h2 id="features-title">Features</h2>
            <ul className={styles.features}>
              {FEATURES.map(({ name, Icon }) => (
                <li className={styles.box} key={name}><Icon size={28} aria-hidden="true" />{name}</li>
              ))}
            </ul>
          </div>
        </section>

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
