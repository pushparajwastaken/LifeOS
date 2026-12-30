import Link from 'next/link'
import { ArrowDown, BookOpen, CalendarDays, ClipboardCheck, Dumbbell, ListChecks, NotebookPen, Repeat, Target } from 'lucide-react'
import { Logo } from '@/components/layout/logo'
import { buttonVariants } from '@/components/ui/button'
import styles from '../landing.module.css'
import { HomePreview } from './home-preview'
import { LandingFrame } from './landing-frame'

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

/** What a signed-out visitor sees at '/' while new accounts get the classic layout. Few words on purpose, and only what the app does today. */
export function LandingPage() {
  return (
    <LandingFrame>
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
    </LandingFrame>
  )
}
