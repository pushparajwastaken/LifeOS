import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { CalendarSettings } from '@/features/calendar/calendar-settings'
import { getCalendarSettingsData } from '@/features/calendar/calendar-service'
import { AccountSettings } from '@/features/settings/components/account-settings'
import { LayoutSettings } from '@/features/settings/components/layout-settings'
import { SharingSettings } from '@/features/settings/components/sharing-settings'
import { getSharingProfile } from '@/features/settings/settings-service'
import styles from '@/components/layout/page.module.css'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Your profile, timezone, sharing choices, data export and connected integrations.',
}

type PageProps = {
  searchParams: Promise<{ authorization?: string | string[]; notice?: string | string[]; section?: string | string[] }>
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function SettingsPage({ searchParams }: PageProps) {
  const [session, calendar, params] = await Promise.all([getPageSession(), getCalendarSettingsData(), searchParams])
  // The other settings keep working when only the sharing choices can't be read.
  const sharing = await getSharingProfile(session.supabase, session.userId).catch(() => 'unavailable' as const)
  const notice = first(params.notice)
  const aboutSharing = first(params.section) === 'sharing'
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <div className={styles.page}>
        <AccountSettings displayName={session.profileDisplayName} timeZone={session.timeZone} email={session.userEmail} notice={aboutSharing ? undefined : notice} />
        <LayoutSettings layout={session.layout} />
        <SharingSettings profile={sharing} notice={aboutSharing ? notice : undefined} />
        {calendar ? <CalendarSettings connection={calendar.connection} authorizationNotice={first(params.authorization)} /> : null}
      </div>
    </AppShell>
  )
}
