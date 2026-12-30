import Link from 'next/link'
import { ArrowDown, CalendarDays, ClipboardPen, GraduationCap, NotebookPen, Timer } from 'lucide-react'
import { Logo } from '@/components/layout/logo'
import { buttonVariants } from '@/components/ui/button'
import styles from '../landing.module.css'
import { LandingFrame } from './landing-frame'
import { StudentPreview } from './student-preview'

/** In the order a student meets them. */
const CORE_PATH = [
  { name: 'Homework', Icon: NotebookPen, about: 'Type “Biology essay friday”. LifeOS reads the day.' },
  { name: 'Timer', Icon: Timer, about: 'Press Start on a to-do. When you stop, your study time is saved.' },
  { name: 'Exams', Icon: ClipboardPen, about: 'Today shows how many days are left until the next one.' },
  { name: 'Calendar', Icon: CalendarDays, about: 'Exams, homework and the study time you planned, in one month.' },
  { name: 'Subjects', Icon: GraduationCap, about: 'One page per subject: homework, exams, notes, marks and study time.' },
]

/** What a signed-out visitor sees at '/' once new accounts get the simpler layout. Only what the app does today. */
export function StudentLanding() {
  return (
    <LandingFrame>
      <section className={styles.opening}>
        <div className={`${styles.inner} ${styles.openingColumns}`}>
          <div>
            <h1>Know what to study next</h1>
            <p className={styles.lead}>LifeOS keeps your homework, exams and study time together, and shows you what to do first.</p>
            <div className={styles.actions}>
              <Link className={buttonVariants({ size: 'lg', className: styles.mainAction })} href="/sign-up">Create account</Link>
              <a className={styles.link} href="#preview">Try it first</a>
            </div>
          </div>
          <div className={styles.picture} role="img" aria-label="Homework, timer, exams, calendar and subjects go into LifeOS, which shows the one thing to do first.">
            <div className={`${styles.sources} ${styles.studentSources}`}>
              {CORE_PATH.map(({ name, Icon }) => <span className={styles.source} key={name}><Icon size={24} />{name}</span>)}
            </div>
            <ArrowDown className={styles.arrow} size={40} strokeWidth={3} />
            <div className={`${styles.ink} ${styles.result}`}>
              <span className={styles.resultBrand}><Logo /></span>
              <span>Do this first</span>
              <span className={styles.resultTask}>Maths problem set</span>
              <span>Due tomorrow</span>
            </div>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.tinted}`} id="preview" aria-labelledby="preview-title">
        <div className={styles.inner}>
          <h2 id="preview-title">Try it</h2>
          <p className={styles.lead}>A sample day. Nothing is saved.</p>
          <StudentPreview />
        </div>
      </section>

      <section className={`${styles.section} ${styles.white}`} id="features" aria-labelledby="features-title">
        <div className={styles.inner}>
          <h2 id="features-title">Features</h2>
          <ol className={styles.corePath}>
            {CORE_PATH.map(({ name, Icon, about }) => (
              <li key={name}>
                <Icon size={28} aria-hidden="true" />
                <div><h3>{name}</h3><p>{about}</p></div>
              </li>
            ))}
          </ol>
          <p className={styles.lead}>Also there when you want them: goals, habits, reading, fitness and study groups.</p>
        </div>
      </section>
    </LandingFrame>
  )
}
