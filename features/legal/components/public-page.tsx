import Link from 'next/link'
import type { ReactNode } from 'react'
import { ThemeButton } from '@/components/layout/theme-button'
import styles from '@/features/landing/landing.module.css'

/** Shown on the privacy and account deletion pages when set. Google Play asks for a way to get in touch. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? ''

/** A plain page anyone can read without signing in, in the landing page's style. */
export function PublicPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#main-content">Skip to main content</a>
      <header className={styles.header}>
        <p className={styles.brand}><Link href="/">LifeOS</Link></p>
        <div className={styles.headerActions}><ThemeButton /></div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className={styles.opening}>
          <h1>{title}</h1>
          <p className={styles.lead}>{intro}</p>
        </section>
        {children}
      </main>
      <footer className={styles.footer}>
        <p className={styles.footerBrand}>LifeOS</p>
        <Link className={styles.link} href="/privacy">Privacy</Link>
        <Link className={styles.link} href="/delete-account">Delete your account</Link>
      </footer>
    </div>
  )
}

export function PublicSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

export const Text = ({ children }: { children: ReactNode }) => <p className={styles.lead}>{children}</p>
