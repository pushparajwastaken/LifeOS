import Link from 'next/link'
import { ThemeButton } from '@/components/layout/theme-button'
import { buttonVariants } from '@/components/ui/button'
import styles from '../landing.module.css'
import { HomePreview } from './home-preview'

const FEATURES = [
  { name: 'Plan the day', text: 'Pick tasks for today, see how many minutes they add up to, and move the rest to tomorrow.' },
  { name: 'Keep habits without the guilt', text: 'Log a full day, a partial one or a rest day. Days you did not schedule never count as misses.' },
  { name: 'See if a goal is moving', text: 'Log a reading or reach a milestone, and see how far along you are.' },
  { name: 'Look back once a week', text: 'Your review starts with what you actually did, next to your wins, misses and next priorities.' },
]

const ALSO_INSIDE = [
  'Calendar', 'Notes', 'Link library', 'Learning log', 'Side quests', 'Books', 'Study subjects', 'Projects',
  'Workouts, runs and sleep', 'Speaking practice', '12-week charts',
]

/** What a signed-out visitor sees at '/'. Describe only what the app does today. */
export function LandingPage() {
  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#main-content">Skip to main content</a>
      <header className={styles.header}>
        <p className={styles.brand}>LifeOS</p>
        <div className={styles.headerActions}>
          <ThemeButton />
          <Link className={styles.link} href="/login">Sign in</Link>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className={styles.opening}>
          <h1>Stop checking five apps to plan one day</h1>
          <p className={styles.lead}>LifeOS keeps your tasks, habits, plans, goals and notes in one place, and shows you what to do now.</p>
          <div className={styles.actions}>
            <Link className={buttonVariants({ size: 'lg', className: styles.mainAction })} href="/sign-up">Create account</Link>
            <a className={styles.link} href="#preview">Try it first</a>
          </div>
          <p className={styles.note}>It takes an email address and a password.</p>
        </section>

        <section className={styles.section} id="preview" aria-labelledby="preview-title">
          <h2 id="preview-title">This is Home. Try it.</h2>
          <p className={styles.note}>Sample data. Nothing you do here is saved.</p>
          <HomePreview />
        </section>

        <section className={styles.section} aria-labelledby="features-title">
          <h2 id="features-title">What you can do with it</h2>
          <dl className={styles.features}>
            {FEATURES.map(({ name, text }) => (
              <div className={styles.feature} key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <h3 className={styles.alsoTitle}>Also inside</h3>
          <ul className={styles.also}>
            {ALSO_INSIDE.map((name) => <li key={name}>{name}</li>)}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="records-title">
          <h2 id="records-title">Your records stay yours</h2>
          <p className={styles.lead}>Other users cannot see them. Download everything as one file whenever you like. Bring your browser bookmarks with you: you choose which links to keep.</p>
        </section>

        <section className={styles.section} aria-labelledby="start-title">
          <h2 id="start-title">Start with today</h2>
          <p className={styles.lead}>Add one task and see what comes first.</p>
          <div className={styles.actions}>
            <Link className={buttonVariants({ size: 'lg', className: styles.mainAction })} href="/sign-up">Create account</Link>
            <p className={styles.signIn}>Already have an account? <Link className={styles.link} href="/login">Sign in</Link></p>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <p className={styles.footerBrand}>LifeOS</p>
        <Link className={styles.link} href="/login">Sign in</Link>
        <Link className={styles.link} href="/sign-up">Create account</Link>
        <Link className={styles.link} href="/privacy">Privacy</Link>
      </footer>
    </div>
  )
}
