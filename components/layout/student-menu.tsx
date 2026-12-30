'use client'

import Link from 'next/link'
import { CalendarRange, CircleUser, GraduationCap, House, type LucideIcon } from 'lucide-react'
import { AddButton } from '@/features/add/components/add-button'
import styles from './app-shell.module.css'
import { STUDENT_LINKS, studentActiveHref } from './student-nav'

const ICONS: Record<string, LucideIcon> = { '/': House, '/calendar': CalendarRange, '/academic': GraduationCap, '/you': CircleUser }

function PlaceLink({ label, href, pathname, className, size }: { label: string; href: string; pathname: string; className: string; size: number }) {
  const Icon = ICONS[href]
  return (
    <Link className={className} href={href} aria-current={studentActiveHref(pathname) === href ? 'page' : undefined}>
      <Icon size={size} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  )
}

/** The sidebar of the simpler layout: Add, then the four places. */
export function StudentSideLinks({ pathname }: { pathname: string }) {
  return (
    <>
      <AddButton className={styles.sideAdd} iconSize={18} />
      <div className={styles.navGroup}>
        {STUDENT_LINKS.map((link) => <PlaceLink key={link.href} {...link} pathname={pathname} className={styles.navLink} size={18} />)}
      </div>
    </>
  )
}

/** The phone bar of the simpler layout: the same four places with Add in the middle. */
export function StudentPhoneLinks({ pathname }: { pathname: string }) {
  const links = STUDENT_LINKS.map((link) => <PlaceLink key={link.href} {...link} pathname={pathname} className={styles.phoneItem} size={22} />)
  return <>{links.slice(0, 2)}<AddButton className={`${styles.phoneItem} ${styles.phoneAdd}`} iconSize={24} />{links.slice(2)}</>
}
