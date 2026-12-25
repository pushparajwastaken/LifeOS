'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  BookMarked,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  Dumbbell,
  FolderKanban,
  Goal,
  GraduationCap,
  House,
  Library,
  ListChecks,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageCircle,
  Moon,
  NotebookPen,
  Repeat,
  Settings2,
  Sun,
  Timer,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Dialog } from '@base-ui/react/dialog'
import { useTheme } from 'next-themes'
import { useState, useSyncExternalStore } from 'react'
import { signOutAction } from '@/app/auth/actions'
import { CommandButton } from '@/features/quick-add/components/command-button'
import styles from './app-shell.module.css'
import { MOBILE_LINKS, MOBILE_MORE_GROUPS, NAV_GROUPS, SETTINGS_LINK, groupHasActive, linkIsActive, pageLabel, type NavLink } from './nav-links'

const ICONS: Record<string, LucideIcon> = {
  '/': House,
  '/tasks': ListChecks,
  '/habits': Repeat,
  '/planner': CalendarDays,
  '/calendar': CalendarRange,
  '/physical': Dumbbell,
  '/intellectual': BookOpen,
  '/academic': GraduationCap,
  '/professional': FolderKanban,
  '/communication': MessageCircle,
  '/goals': Goal,
  '/quests': MapIcon,
  '/learning': Timer,
  '/library': BookMarked,
  '/knowledge': Library,
  '/reviews': NotebookPen,
  '/analytics': Activity,
  '/settings': Settings2,
}

function NavIcon({ href, size }: { href: string; size: number }) {
  const Icon = ICONS[href] ?? House
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />
}

const subscribeToNothing = () => () => {}

/** The server cannot know the theme, so the first render matches the server and the real theme follows. */
function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(subscribeToNothing, () => true, () => false)
  const isDark = mounted && resolvedTheme === 'dark'

  return (
    <button className={styles.themeButton} type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
      {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  )
}

function PageLink({ label, href, pathname, onNavigate }: NavLink & { pathname: string; onNavigate?: () => void }) {
  return (
    <Link className={styles.navLink} href={href} aria-current={linkIsActive(pathname, href) ? 'page' : undefined} onClick={onNavigate}>
      <NavIcon href={href} size={18} />
      <span>{label}</span>
    </Link>
  )
}

function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button className={styles.navLink} type="submit"><LogOut size={18} aria-hidden="true" /><span>Sign out</span></button>
    </form>
  )
}

/** The last item of the phone bar: a sheet that reaches every page the bar has no room for. */
function MoreSheet({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  const active = MOBILE_MORE_GROUPS.some((group) => groupHasActive(group, pathname))

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={styles.phoneItem} data-active={active || undefined}>
        <Menu size={22} aria-hidden="true" />
        <span>More</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.sheetBackdrop} />
        <Dialog.Popup className={styles.sheet}>
          <div className={styles.sheetHeader}>
            <Dialog.Title className={styles.sheetTitle}>More</Dialog.Title>
            <Dialog.Close className={styles.themeButton} aria-label="Close"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <nav aria-label="More pages">
            {MOBILE_MORE_GROUPS.map((group) => (
              <div key={group.id} className={styles.sheetGroup}>
                <h3 className={styles.groupLabel}>{group.id === 'more' ? 'Everything else' : group.label}</h3>
                <div className={styles.sheetLinks}>
                  {group.links.map((link) => <PageLink key={link.href} {...link} pathname={pathname} onNavigate={() => setOpen(false)} />)}
                </div>
              </div>
            ))}
          </nav>
          <SignOutButton />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function AppShell({ children, userName, userEmail }: { children: React.ReactNode; userName?: string; userEmail?: string }) {
  const pathname = usePathname()
  return (
    <div className={styles.frame}>
      <a className={styles.skipLink} href="#main-content">Skip to main content</a>
      <aside className={styles.sidebar} aria-label="Main navigation">
        <Link href="/" className={styles.brand} aria-label="LifeOS home">LifeOS</Link>
        <nav className={styles.sideNav} aria-label="Pages">
          {NAV_GROUPS.map((group) => {
            const links = group.links.map((link) => <PageLink key={link.href} {...link} pathname={pathname} />)
            if (!group.collapsible) return <div key={group.id} className={styles.navGroup}><p className={styles.groupLabel}>{group.label}</p>{links}</div>
            return (
              <details key={`${group.id}-${groupHasActive(group, pathname)}`} className={styles.navGroup} open={groupHasActive(group, pathname) || undefined}>
                <summary className={styles.groupLabel}>{group.label}<ChevronRight size={16} aria-hidden="true" /></summary>
                {links}
              </details>
            )
          })}
        </nav>
        <div className={styles.sidebarBottom}>
          {userName ? <p className={styles.userName} title={userName}>{userName}</p> : null}
          <PageLink {...SETTINGS_LINK} pathname={pathname} />
          <SignOutButton />
        </div>
      </aside>

      <div className={styles.column}>
        <header className={styles.topbar}>
          <Link href="/" className={styles.topbarBrand} aria-label="LifeOS home">LifeOS</Link>
          <p className={styles.topbarTitle}>{pageLabel(pathname)}</p>
          <div className={styles.topbarActions}>
            {/* Wide screens. CSS shows only one of the two buttons at a time. */}
            <div className={styles.commandSlot}><CommandButton userEmail={userEmail} /></div>
            <ThemeButton />
          </div>
        </header>
        <main id="main-content" className={styles.main} tabIndex={-1}>{children}</main>
        {/* Phones, within thumb reach above the bar. */}
        <div className={styles.commandSlotPhone}><CommandButton userEmail={userEmail} /></div>
        <nav className={styles.phoneBar} aria-label="Phone navigation">
          {MOBILE_LINKS.map(({ label, href }) => (
            <Link key={href} className={styles.phoneItem} href={href} aria-current={linkIsActive(pathname, href) ? 'page' : undefined}>
              <NavIcon href={href} size={22} />
              <span>{label}</span>
            </Link>
          ))}
          <MoreSheet pathname={pathname} />
        </nav>
      </div>
    </div>
  )
}
